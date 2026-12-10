from fastapi import APIRouter, HTTPException, Request, Header
from models import (
    ActivateLicenseRequest,
    VerifyLicenseRequest,
    CreateLicenseKeyRequest,
    CreateOfflineRequest,
    BatchReportRequest,
    AnonymousBatchReportRequest,
)
from pydantic import BaseModel
from dependencies import verify_token
import database as db
import logging

router = APIRouter()
logger = logging.getLogger("license_server")

router = APIRouter()

# 试用防刷：同一公网 IP 每天最多申请的试用次数（出口 NAT 的公司多台机器
# 共享一个 IP，阈值不能是 1；正常用户装一台只会触发 1 次）
TRIAL_PER_IP_DAILY = 10
_trial_ip_counter: dict = {}  # {ip: (date_str, count)}

class DecodeLicenseRequest(BaseModel):
    license_code: str


@router.post("/activate")
async def activate(request: Request, req: ActivateLicenseRequest, machine_code: str):
    """Activate a license key using the short license code.

    Customer provides the short license code (GLY-XXXX-XXXX-XXXX-XXXX) received via email.
    Server returns the auth_code which is RSA encrypted for client local verification.
    """
    client_ip = request.client.host if request.client else None

    result = await db.activate_license(req.license_key, machine_code)
    if result.get("success"):
        await db.log_usage(machine_code, "activate", req.license_key, client_ip)
        return {
            "success": True,
            "data": {
                "license_key": result.get("license_key"),  # Short format for display
                "auth_code": result.get("auth_code"),  # RSA encrypted for client verification
                "license_type": result.get("license_type"),
                "activated_at": result.get("activated_at"),
                "expires_at": result.get("expires_at")
            }
        }
    await db.log_usage(machine_code, "reject", req.license_key, client_ip)
    raise HTTPException(status_code=400, detail=result.get("error", "Activation failed"))


@router.post("/verify")
async def verify(request: Request, req: VerifyLicenseRequest, machine_code: str):
    """Verify license status and get auth code for client"""
    client_ip = request.client.host if request.client else None

    result = await db.verify_license(machine_code, req.license_key)
    logger.info(f"Verify license: key={req.license_key}, machine={machine_code}, result={result}")
    await db.log_usage(machine_code, "verify", req.license_key, client_ip)

    if result.get("valid"):
        return {"success": True, "data": result}
    return {"success": False, "error": result.get("error", "Verification failed"), "data": None}


@router.post("/report")
async def report_usage(req: BatchReportRequest):
    """Receive machine-bound usage reports from licensed clients."""
    reports = [r.model_dump() for r in req.reports]
    result = await db.save_usage_reports(reports)
    return {"success": True, "count": result.get("count", 0)}


@router.post("/report/anonymous")
async def report_anonymous_usage(req: AnonymousBatchReportRequest):
    """Receive anonymous usage reports without machine or serial identifiers."""
    reports = [r.model_dump() for r in req.reports]
    result = await db.save_anonymous_usage_reports(reports)
    return {"success": True, "count": result.get("count", 0)}


@router.get("/stats/anonymous")
async def get_anonymous_stats(project: str = None, page: int = 1, page_size: int = 20, authorization: str = Header(None)):
    """Get anonymous app usage reports (admin only)."""
    await verify_token(authorization)
    stats = await db.get_anonymous_usage_reports(project, page, page_size)
    return {"success": True, "data": stats}


@router.get("/stats")
async def get_stats(project: str = None, page: int = 1, page_size: int = 20, source: str = None, authorization: str = Header(None)):
    """Get usage statistics (admin only).

    source: 可选，按授权来源过滤（online/offline），离线签发的机器单独统计"""
    await verify_token(authorization)
    stats = await db.get_usage_stats(project, page, page_size, source)
    return {"success": True, "data": stats}


@router.post("/create_key")
async def create_key(req: CreateLicenseKeyRequest, authorization: str = Header(None)):
    """Create a new license key (admin only)."""
    await verify_token(authorization)
    result = await db.create_license_key(req.license_type, req.project, req.expires_at)
    if result.get("success"):
        return {
            "success": True,
            "license_key": result.get("license_key"),
            "auth_code": result.get("auth_code"),
            "expires_at": result.get("expires_at")
        }
    raise HTTPException(status_code=400, detail=result.get("error", "Failed to create key"))


@router.post("/create_offline")
async def create_offline(req: CreateOfflineRequest, authorization: str = Header(None)):
    """为网络隔绝环境签发离线授权包（admin only）。

    machine_code 来自客户端「导出申请文件」；返回的 package JSON 由客户
    保存为文件，在客户端「导入授权文件」完成授权。"""
    await verify_token(authorization)
    result = await db.create_offline_license(
        req.license_type, req.project, req.machine_code.strip(), req.expires_at
    )
    if result.get("success"):
        return {"success": True, "package": result["package"]}
    raise HTTPException(status_code=400, detail=result.get("error", "Failed to create offline license"))


@router.post("/revoke")
async def revoke(license_key: str, authorization: str = Header(None)):
    """Revoke a license key by short license code"""
    await verify_token(authorization)
    result = await db.revoke_license(license_key)
    if result.get("success"):
        return {"success": True}
    raise HTTPException(status_code=400, detail="Failed to revoke key")


@router.post("/unbind")
async def unbind(license_key: str, authorization: str = Header(None)):
    """Unbind a license by clearing machine code and bound flag"""
    await verify_token(authorization)
    result = await db.unbind_license(license_key)
    if result.get("success"):
        return {"success": True}
    raise HTTPException(status_code=400, detail="Failed to unbind key")


@router.post("/key/delete/{id}")
async def delete_key(id: int, authorization: str = Header(None)):
    """Delete a license key completely by ID"""
    await verify_token(authorization)
    result = await db.delete_license_key(id)
    if result.get("success"):
        return {"success": True}
    raise HTTPException(status_code=400, detail="Failed to delete key")


@router.get("/keys")
async def list_keys(project: str = None, page: int = 1, page_size: int = 20, authorization: str = Header(None)):
    """List license keys with pagination (admin only)"""
    await verify_token(authorization)
    result = await db.get_all_license_keys(project, page, page_size)
    return {"success": True, "data": result["data"], "total": result["total"], "page": page, "page_size": page_size}


@router.get("/keys/stats")
async def get_keys_stats(project: str = None, authorization: str = Header(None)):
    """Get license key statistics (admin only)"""
    await verify_token(authorization)
    stats = await db.get_license_key_stats(project)
    return {"success": True, "data": stats}


@router.get("/usage/detail")
async def get_usage_detail(project: str = None, page: int = 1, page_size: int = 20, authorization: str = Header(None)):
    """Get usage detail records with pagination (admin only)"""
    await verify_token(authorization)
    result = await db.get_usage_detail_records(project, page, page_size)
    return {"success": True, "data": result["data"], "total": result["total"], "page": page, "page_size": page_size}


@router.post("/decode")
async def decode_license(req: DecodeLicenseRequest, authorization: str = Header(None)):
    """Decode auth code to get exp/jti/start_at (admin only)."""
    await verify_token(authorization)
    result = db.decode_auth_code(req.license_code)
    if result:
        if result["exp"] == 0:
            return {"success": True, "data": {"exp": 0, "is_permanent": True}}
        return {"success": True, "data": {"exp": result["exp"], "start_at": result["start_at"], "is_permanent": False}}
    return {"success": False, "error": "无效的授权码"}


@router.delete("/usage/record/{machine_code}")
async def delete_usage_record(machine_code: str, project: str = None, authorization: str = Header(None)):
    """Delete usage record by machine code (admin only); project 提供时只删该产品的记录"""
    await verify_token(authorization)
    result = await db.delete_usage_record(machine_code, project)
    if result.get("success"):
        return {"success": True}
    raise HTTPException(status_code=400, detail=result.get("error", "删除失败"))


@router.delete("/usage/detail/{id}")
async def delete_usage_detail(id: int, authorization: str = Header(None)):
    """Delete usage detail record by id (admin only)"""
    await verify_token(authorization)
    result = await db.delete_usage_detail(id)
    if result.get("success"):
        return {"success": True}
    raise HTTPException(status_code=400, detail=result.get("error", "删除失败"))


@router.post("/trial")
async def get_trial(request: Request, machine_code: str, project: str = "zupu"):
    """Get or create trial license for a machine code (no auth required).

    Client calls this on first startup to get a trial license.
    Server generates short license key, auto-activates with machine code,
    and returns auth_code for client local verification.
    project: 项目编码（zupu/rtpshark...），试用按项目隔离，同一台机器
    每个项目各自一份试用，互不吊销。
    """
    client_ip = request.client.host if request.client else None

    # 试用防刷：客户端本地机器码是硬件指纹（删文件/重装不变），正常用户
    # 每台机器只会申请一次；超频说明有人在用随机机器码刷试用，直接拒绝
    if client_ip:
        from datetime import date as _date
        today = _date.today().isoformat()
        ip_date, ip_count = _trial_ip_counter.get(client_ip, ("", 0))
        if ip_date != today:
            _trial_ip_counter[client_ip] = (today, 0)
            ip_count = 0
        if ip_count >= TRIAL_PER_IP_DAILY:
            logger.warning(f"Trial rate limited: ip={client_ip}")
            raise HTTPException(status_code=429, detail="试用申请过于频繁，请联系客服")
        _trial_ip_counter[client_ip] = (today, ip_count + 1)

    try:
        # Check if machine already has a trial license (within this project)
        existing_trial = await db.get_trial_by_machine_code(machine_code, project)
        if existing_trial:
            # Revoke other licenses for this machine (except the trial),
            # 只吊销同项目的其他授权，不影响同一机器上其他产品的授权
            await db.revoke_other_licenses(machine_code, existing_trial["license_key"], project)
            # Re-activate the existing trial license (this will unbind other licenses for this machine)
            activate_result = await db.activate_license(existing_trial["license_key"], machine_code)
            if not activate_result.get("success"):
                logger.error(f"Trial activation failed: {activate_result.get('error')}")
                raise HTTPException(status_code=500, detail=activate_result.get("error", "Failed to reactivate trial license"))
            await db.log_usage(machine_code, "trial_reuse", existing_trial["license_key"], client_ip)
            return {
                "success": True,
                "data": {
                    "license_key": existing_trial["license_key"],  # Short format for display
                    "auth_code": activate_result.get("auth_code"),  # RSA encrypted for client verification
                    "license_type": existing_trial["license_type"],
                    "activated_at": activate_result.get("activated_at"),
                    "expires_at": activate_result.get("expires_at"),
                    "is_existing": True
                }
            }

        # Create new trial license
        # Step 1: Create short license key in database
        result = await db.create_license_key("trial", project)

        if not result.get("success"):
            logger.error(f"Trial creation failed: {result.get('error')}")
            raise HTTPException(status_code=500, detail=result.get("error", "Failed to create trial license"))

        trial_key = result.get("license_key")

        # Step 2: Activate with machine code (this will unbind other licenses for this machine)
        activate_result = await db.activate_license(trial_key, machine_code)
        if not activate_result.get("success"):
            logger.error(f"Trial activation failed: {activate_result.get('error')}")
            raise HTTPException(status_code=500, detail="Failed to activate trial license")

        await db.log_usage(machine_code, "trial_create", trial_key, client_ip)

        return {
            "success": True,
            "data": {
                "license_key": trial_key,  # Short format for display
                "auth_code": activate_result.get("auth_code"),  # RSA encrypted for client verification
                "license_type": "trial",
                "activated_at": activate_result.get("activated_at"),
                "expires_at": activate_result.get("expires_at"),
                "is_existing": False
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Trial endpoint error: {type(e).__name__}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")
