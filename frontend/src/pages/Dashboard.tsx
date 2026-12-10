import { useState, useEffect, useRef } from 'react'
import { Key, BarChart3, LogOut, Copy, Check, Plus, RefreshCw, Folder, Edit2, Trash2, X } from 'lucide-react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

const CHART_COLORS = ['#667eea', '#764ba2', '#f97316', '#10b981', '#3b82f6', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

interface DashboardProps {
  onLogout: () => void
}

interface Project {
  id: number
  name: string
  code: string
  disabled: boolean
  created_at: string
  updated_at: string
}

export default function Dashboard({ onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<'generate' | 'key_list' | 'usage_stats' | 'keys_stats' | 'projects' | 'usage_list' | 'usage_detail' | 'usage_anonymous'>('generate')
  const [activeMenu, setActiveMenu] = useState<'license' | 'stats' | 'usage'>('license')
  const [licenseType, setLicenseType] = useState<'year' | 'permanent' | 'custom'>('year')
  const [customExpiry, setCustomExpiry] = useState('')
  const [generatedKey, setGeneratedKey] = useState('')
  const [generatedLicenseKey, setGeneratedLicenseKey] = useState('')  // 许可证（短格式）
  const [isGenerating, setIsGenerating] = useState(false)
  const [copiedLicenseKey, setCopiedLicenseKey] = useState(false)
  const [copiedJwtKey, setCopiedJwtKey] = useState(false)
  const [stats, setStats] = useState<any>(null)
  const [isLoadingStats, setIsLoadingStats] = useState(false)
  const [error, setError] = useState('')
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')

  // Decode license
  const [decodeInput, setDecodeInput] = useState('')
  const [decodeResult, setDecodeResult] = useState<any>(null)
  const [decodeError, setDecodeError] = useState('')

  const [offlineMachineCode, setOfflineMachineCode] = useState('')
  const [offlinePackage, setOfflinePackage] = useState('')
  const [isCreatingOffline, setIsCreatingOffline] = useState(false)
  const [offlineError, setOfflineError] = useState('')
  const [copiedOffline, setCopiedOffline] = useState(false)

  // License keys management
  const [licenseKeys, setLicenseKeys] = useState<any[]>([])
  const [keysStats, setKeysStats] = useState<any>(null)
  const [isLoadingKeys, setIsLoadingKeys] = useState(false)
  const [licenseDetail, setLicenseDetail] = useState<any>(null)
  const [showLicenseDetailModal, setShowLicenseDetailModal] = useState(false)

  // Projects management
  const [projects, setProjects] = useState<Project[]>([])
  const [isLoadingProjects, setIsLoadingProjects] = useState(false)
  const [showProjectModal, setShowProjectModal] = useState(false)
  const [showProjectsListModal, setShowProjectsListModal] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [projectForm, setProjectForm] = useState({ name: '', code: '', disabled: false })
  const [projectError, setProjectError] = useState('')
  const [currentProject, setCurrentProject] = useState<Project | null>(null)
  const projectsLoaded = useRef(false)

  // Usage detail records
  const [usageDetail, setUsageDetail] = useState<any[]>([])
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [anonymousReports, setAnonymousReports] = useState<any[]>([])
  const [anonymousReportTotal, setAnonymousReportTotal] = useState(0)

  // Usage list filter
  const [usageListFilter, setUsageListFilter] = useState({ machine_code: '', ip: '', country: '', region: '', city: '' })

  // Usage detail filter
  const [usageDetailFilter, setUsageDetailFilter] = useState({ machine_code: '', ip: '', country: '', region: '', city: '' })

  // Pagination states
  const [keysPage, setKeysPage] = useState(1)
  const [keysTotal, setKeysTotal] = useState(0)
  const [keysPageSize, setKeysPageSize] = useState(20)
  const [keysSearch, setKeysSearch] = useState('')
  const [keysTypeFilter, setKeysTypeFilter] = useState('')
  const [keysStatusFilter, setKeysStatusFilter] = useState('')
  const [keysSourceFilter, setKeysSourceFilter] = useState('')
  // 使用统计按授权来源切换：offline = 离线签发的机器单独统计
  const [usageSourceFilter, setUsageSourceFilter] = useState<'all' | 'online' | 'offline'>('all')
  const [usageChartPages, setUsageChartPages] = useState<Record<string, { page: number; pageSize: number }>>({})
  const [selectedOsFamily, setSelectedOsFamily] = useState<string | null>(null)
  const updateUsageChartPage = (key: string, changes: Partial<{ page: number; pageSize: number }>) => {
    setUsageChartPages(current => ({
      ...current,
      [key]: { ...{ page: 1, pageSize: 10 }, ...current[key], ...changes }
    }))
  }
  const usageChartPage = (key: string) => usageChartPages[key] || { page: 1, pageSize: 10 }
  const setUsageSource = (source: 'all' | 'online' | 'offline') => {
    setUsageSourceFilter(source)
    setUsageChartPages({})
    loadStats(1, undefined, source)
  }
  const [usageListPage, setUsageListPage] = useState(1)
  const [usageListTotal, setUsageListTotal] = useState(0)
  const [usageDetailPage, setUsageDetailPage] = useState(1)
  const [usageDetailTotal, setUsageDetailTotal] = useState(0)
  const [usageDetailPageSize, setUsageDetailPageSize] = useState(20)
  const [usageListPageSize, setUsageListPageSize] = useState(20)

  // Confirm modal state
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean
    title: string
    message: string
    onConfirm: () => void
    confirmText?: string
    cancelText?: string
    danger?: boolean
  }>({ show: false, title: '', message: '', onConfirm: () => {} })

  // Load license keys with pagination
  const loadLicenseKeys = async (page = 1, pageSize?: number) => {
    setIsLoadingKeys(true)
    const size = pageSize ?? keysPageSize
    try {
      const url = currentProject ? `/api/license/keys?project=${currentProject.code}&page=${page}&page_size=${size}` : `/api/license/keys?page=${page}&page_size=${size}`
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
      })
      if (res.ok) {
        const data = await res.json()
        setLicenseKeys(data.data)
        setKeysTotal(data.total || 0)
        setKeysPage(page)
      }
    } catch (err) {
      console.error('加载许可证失败:', err)
    } finally {
      setIsLoadingKeys(false)
    }
  }

  // 加载项目列表 (防止 StrictMode 下重复调用)
  useEffect(() => {
    if (projectsLoaded.current) return
    projectsLoaded.current = true
    loadProjects()
  }, [])

  const generateKey = async () => {
    setIsGenerating(true)
    setError('')
    setGeneratedKey('')
    setGeneratedLicenseKey('')

    try {
      // Calculate expires_at based on license type
      let expiresAt = null
      if (licenseType === 'year') {
        const d = new Date()
        d.setFullYear(d.getFullYear() + 1)
        expiresAt = d.toISOString().slice(0, 19).replace('T', ' ')
      } else if (licenseType === 'custom' && customExpiry) {
        // Convert datetime-local format (YYYY-MM-DDTHH:MM) to backend format (YYYY-MM-DD HH:MM:SS)
        expiresAt = customExpiry.replace('T', ' ') + ':00'
      }

      const res = await fetch('/api/license/create_key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        },
        body: JSON.stringify({
          license_type: licenseType,
          project: currentProject?.code || 'zupu',
          expires_at: expiresAt
        })
      })

      if (res.ok) {
        const data = await res.json()
        // license_key: 短格式（客户输入的许可证）
        // auth_code: JWT格式（授权码）
        setGeneratedKey(data.auth_code)
        setGeneratedLicenseKey(data.license_key)
      } else {
        const data = await res.json()
        setError(data.detail || '生成失败')
      }
    } catch (err) {
      setError('网络错误')
    } finally {
      setIsGenerating(false)
    }
  }

  const copyKey = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(generatedKey)
    } else {
      // Fallback for older browsers
      const textarea = document.createElement('textarea')
      textarea.value = generatedKey
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    setCopiedJwtKey(true)
    setTimeout(() => setCopiedJwtKey(false), 2000)
  }

  const copyToClipboard = (text: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
  }

  // 离线授权包下载为 JSON 文件，发给客户导入桌面端
  const downloadOfflinePackage = () => {
    if (!offlinePackage) return
    let licenseKey = 'license'
    try {
      const parsed = JSON.parse(offlinePackage)
      if (parsed.license_key) licenseKey = parsed.license_key
    } catch { /* 用默认文件名 */ }
    const blob = new Blob([offlinePackage], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `offline-${licenseKey}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // 离线授权签发：授权类型复用上方的选择器（year/permanent/custom）
  const createOfflinePackage = async () => {
    setIsCreatingOffline(true)
    setOfflineError('')
    setOfflinePackage('')
    try {
      let expiresAt: string | null = null
      if (licenseType === 'custom' && customExpiry) {
        expiresAt = customExpiry.replace('T', ' ') + ':00'
      }
      const res = await fetch('/api/license/create_offline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        },
        body: JSON.stringify({
          license_type: licenseType,
          project: currentProject?.code || 'zupu',
          machine_code: offlineMachineCode.trim(),
          expires_at: expiresAt
        })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setOfflinePackage(JSON.stringify(data.package))
      } else {
        setOfflineError(data.detail || '签发失败')
      }
    } catch {
      setOfflineError('网络错误')
    } finally {
      setIsCreatingOffline(false)
    }
  }

  const decodeLicense = async () => {
    if (!decodeInput.trim()) {
      setDecodeError('请输入授权码')
      setDecodeResult(null)
      return
    }

    try {
      const res = await fetch('/api/license/decode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        },
        body: JSON.stringify({ license_code: decodeInput.trim() })
      })

      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          // Handle permanent license
          if (data.data.is_permanent) {
            setDecodeResult({
              exp: 0,
              expDate: '永久有效',
              start_at: data.data.start_at || '-',
              isExpired: false,
              isPermanent: true
            })
          } else {
            // Convert timestamp to readable date
            const expDate = new Date(data.data.exp * 1000)
            // Format start_at if available
            const startAt = data.data.start_at
              ? new Date(data.data.start_at).toLocaleString('zh-CN', {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                })
              : '-'
            setDecodeResult({
              exp: data.data.exp,
              expDate: expDate.toLocaleString('zh-CN', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              }),
              start_at: startAt,
              isExpired: expDate < new Date(),
              isPermanent: false
            })
          }
          setDecodeError('')
        } else {
          setDecodeResult(null)
          setDecodeError(data.error || '解码失败')
        }
      } else {
        setDecodeResult(null)
        setDecodeError('解码请求失败')
      }
    } catch (err) {
      setDecodeResult(null)
      setDecodeError('网络错误')
    }
  }

  const loadStats = async (page = 1, pageSize?: number, sourceOverride?: 'all' | 'online' | 'offline') => {
    setIsLoadingStats(true)
    setError('')
    const size = pageSize ?? usageListPageSize

    try {
      const source = sourceOverride ?? usageSourceFilter
      const sourceParam = source !== 'all' ? `&source=${source}` : ''
      const url = currentProject
        ? `/api/license/stats?project=${currentProject.code}&page=${page}&page_size=${size}${sourceParam}`
        : `/api/license/stats?page=${page}&page_size=${size}${sourceParam}`
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        }
      })

      if (res.ok) {
        const data = await res.json()
        setStats(data.data)
        setUsageListTotal(data.data.total || 0)
        setUsageListPage(data.data.page || 1)
      } else {
        setError('获取统计失败')
      }
    } catch (err) {
      setError('网络错误')
    } finally {
      setIsLoadingStats(false)
    }
  }

  const loadAnonymousReports = async () => {
    try {
      const project = currentProject ? `?project=${encodeURIComponent(currentProject.code)}` : ''
      const res = await fetch(`/api/license/stats/anonymous${project}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
      })
      if (res.ok) {
        const data = await res.json()
        setAnonymousReports(data.data.items || [])
        setAnonymousReportTotal(data.data.total || 0)
      }
    } catch {
      setError('获取匿名使用统计失败')
    }
  }

  const loadUsageDetail = async (page = 1, pageSize?: number) => {
    setIsLoadingDetail(true)
    const size = pageSize ?? usageDetailPageSize
    try {
      const url = currentProject ? `/api/license/usage/detail?project=${currentProject.code}&page=${page}&page_size=${size}` : `/api/license/usage/detail?page=${page}&page_size=${size}`
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        }
      })
      if (res.ok) {
        const data = await res.json()
        setUsageDetail(data.data)
        setUsageDetailTotal(data.total || 0)
        setUsageDetailPage(data.page || 1)
      }
    } catch (err) {
      console.error('获取使用明细失败:', err)
    } finally {
      setIsLoadingDetail(false)
    }
  }

  const deleteUsageRecord = async (machine_code: string) => {
    setConfirmModal({
      show: true,
      title: '删除确认',
      message: `确定删除机器码为 ${machine_code} 的记录吗？`,
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/license/usage/record/${machine_code}${currentProject ? `?project=${currentProject.code}` : ''}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
            }
          })
          if (res.ok) {
            loadStats()
          }
        } catch (err) {
          console.error('删除失败:', err)
        }
      }
    })
  }

  const deleteUsageDetail = async (id: number) => {
    setConfirmModal({
      show: true,
      title: '删除确认',
      message: '确定删除该明细记录吗？',
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/license/usage/detail/${id}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
            }
          })
          if (res.ok) {
            loadUsageDetail()
          }
        } catch (err) {
          console.error('删除失败:', err)
        }
      }
    })
  }

  const changePassword = async () => {
    setPasswordError('')

    try {
      const res = await fetch('/api/admin/change_password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
      })

      if (res.ok) {
        setShowPasswordModal(false)
        setCurrentPassword('')
        setNewPassword('')
        alert('密码修改成功')
      } else {
        const data = await res.json()
        setPasswordError(data.error || '修改失败')
      }
    } catch (err) {
      setPasswordError('网络错误')
    }
  }

  const TableLongText = ({ value }: { value: string }) => (
    <span title={value} style={styles.tableLongText}>{value || '-'}</span>
  )

  // Detail row component for license detail modal
  const DetailRow = ({ label, value, mono = false }: { label: string, value: string, mono?: boolean }) => (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '12px 0',
      borderBottom: '1px solid #f0f0f0',
      gap: '20px',
      minHeight: '44px'
    }}>
      <span style={{ fontSize: '14px', color: '#888', flexShrink: 0 }}>{label}</span>
      <span style={{
        fontSize: '14px',
        color: '#333',
        fontFamily: mono || value.includes('GLY') || value.includes('GLP') || value.includes('GLT') || value.includes('GLC') ? 'monospace' : 'inherit',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
      }}>{value}</span>
    </div>
  )

  // Project management functions
  const loadProjects = async () => {
    setIsLoadingProjects(true)
    try {
      const res = await fetch('/api/projects', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
      })
      if (res.ok) {
        const data = await res.json()
        setProjects(data.data)
        // Auto-select first enabled project if none selected
        if (!currentProject && data.data.filter((p: Project) => !p.disabled).length > 0) {
          const firstEnabled = data.data.find((p: Project) => !p.disabled)
          setCurrentProject(firstEnabled)
        }
      }
    } catch (err) {
      console.error('加载项目失败:', err)
    } finally {
      setIsLoadingProjects(false)
    }
  }

  const openProjectModal = (project?: Project) => {
    if (project) {
      setEditingProject(project)
      setProjectForm({ name: project.name, code: project.code, disabled: project.disabled })
    } else {
      setEditingProject(null)
      setProjectForm({ name: '', code: '', disabled: false })
    }
    setProjectError('')
    setShowProjectModal(true)
  }

  const closeProjectModal = () => {
    setShowProjectModal(false)
    setEditingProject(null)
    setProjectForm({ name: '', code: '', disabled: false })
    setProjectError('')
  }

  const saveProject = async () => {
    setProjectError('')
    if (!projectForm.name || !projectForm.code) {
      setProjectError('请填写名称和编码')
      return
    }

    try {
      const url = editingProject ? `/api/projects/${editingProject.id}` : '/api/projects/save'
      const method = editingProject ? 'PUT' : 'POST'
      console.log(url, method, projectForm)
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('admin_token')}`
        },
        body: JSON.stringify(projectForm)
      })

      if (res.ok) {
        closeProjectModal()
        loadProjects()
      } else {
        const data = await res.json()
        setProjectError(data.detail || '保存失败')
      }
    } catch (err) {
      setProjectError('网络错误')
    }
  }

  const deleteProject = async (project: Project) => {
    setConfirmModal({
      show: true,
      title: '删除确认',
      message: `确定要删除项目"${project.name}"吗？此操作不可恢复！`,
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/projects/${project.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
          })
          if (res.ok) {
            loadProjects()
            if (currentProject?.id === project.id) {
              setCurrentProject(null)
            }
          } else {
            const data = await res.json()
            alert(data.detail || '删除失败')
          }
        } catch (err) {
          alert('网络错误')
        }
      }
    })
  }

  const loadKeysStats = async () => {
    try {
      const statsUrl = currentProject ? `/api/license/keys/stats?project=${currentProject.code}` : '/api/license/keys/stats'
      const statsRes = await fetch(statsUrl, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
      })
      if (statsRes.ok) {
        const statsData = await statsRes.json()
        setKeysStats(statsData.data)
      }
    } catch (err) {
      console.error('加载统计失败:', err)
    }
  }

  const openLicenseDetail = (license: any) => {
    setLicenseDetail(license)
    setShowLicenseDetailModal(true)
  }

  const revokeLicenseKey = async (licenseKey: string) => {
    setConfirmModal({
      show: true,
      title: '撤销确认',
      message: `确定要撤销许可证 ${licenseKey} 吗？撤销后该许可证将无法使用。`,
      confirmText: '撤销',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/license/revoke?license_key=${encodeURIComponent(licenseKey)}`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
          })
          if (res.ok) {
            loadLicenseKeys()
          } else {
            const data = await res.json()
            alert(data.detail || '撤销失败')
          }
        } catch (err) {
          alert('网络错误')
        }
      }
    })
  }

  const unbindLicenseKey = async (licenseKey: string) => {
    setConfirmModal({
      show: true,
      title: '解绑确认',
      message: `确定要解绑许可证 ${licenseKey} 吗？解绑后将清除绑定的机器码。`,
      confirmText: '解绑',
      danger: false,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/license/unbind?license_key=${encodeURIComponent(licenseKey)}`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
          })
          if (res.ok) {
            loadLicenseKeys()
          } else {
            const data = await res.json()
            alert(data.detail || '解绑失败')
          }
        } catch (err) {
          alert('网络错误')
        }
      }
    })
  }

  const deleteLicenseKey = async (id: number) => {
    setConfirmModal({
      show: true,
      title: '删除确认',
      message: '确定要删除该许可证吗？此操作不可恢复！',
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, show: false }))
        try {
          const res = await fetch(`/api/license/key/delete/${id}`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('admin_token')}` }
          })
          if (res.ok) {
            loadLicenseKeys()
          } else {
            const data = await res.json()
            alert(data.detail || '删除失败')
          }
        } catch (err) {
          alert('网络错误')
        }
      }
    })
  }

  const renderUsageChart = (title: string, key: string, data: any[] = [], onItemClick?: (item: any) => void, onBack?: () => void, detailTitle?: string) => {
    const sortedData = [...data].sort((a, b) => Number(b.value) - Number(a.value))
    const pagination = usageChartPage(key)
    const totalPages = Math.max(1, Math.ceil(sortedData.length / pagination.pageSize))
    const page = Math.min(pagination.page, totalPages)
    const pageItems = sortedData.slice((page - 1) * pagination.pageSize, page * pagination.pageSize)

    return (
      <div key={key} style={{ ...styles.card, flex: 1, minWidth: 360 }}>
        <div style={styles.cardHeader}>
          <h3 style={styles.cardTitle}>{detailTitle || title}</h3>
          {onBack && <button style={styles.paginationButton} onClick={onBack}>返回系统分类</button>}
        </div>
        {sortedData.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px 12px', minHeight: 250 }}>
            <div style={{ flex: 1, minWidth: 150, height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sortedData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80}>
                    {sortedData.map((item: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} onClick={() => onItemClick?.(item)} style={onItemClick ? { cursor: 'pointer' } : undefined} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ width: 170, flexShrink: 0, fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: '#666', padding: '6px 4px', borderBottom: '1px solid #eee' }}>
                <span>名称</span><span>数量</span>
              </div>
              <div style={{ minHeight: 200 }}>
                {pageItems.map((item: any, index: number) => (
                  <div key={`${item.name}-${index}`} title={item.name} onClick={() => onItemClick?.(item)} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 4px', borderBottom: '1px solid #f2f2f2', cursor: onItemClick ? 'pointer' : undefined }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: onItemClick ? '#4f46e5' : '#444' }}>{item.name}</span>
                    <strong style={{ flexShrink: 0, color: '#333' }}>{item.value}</strong>
                  </div>
                ))}
              </div>
              {sortedData.length > pagination.pageSize && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingTop: 8 }}>
                  <button style={page <= 1 ? styles.paginationButtonDisabled : styles.paginationButton} disabled={page <= 1} onClick={() => updateUsageChartPage(key, { page: page - 1 })}>上一页</button>
                  <span style={{ fontSize: 11, color: '#666', whiteSpace: 'nowrap' }}>{page}/{totalPages}</span>
                  <button style={page >= totalPages ? styles.paginationButtonDisabled : styles.paginationButton} disabled={page >= totalPages} onClick={() => updateUsageChartPage(key, { page: page + 1 })}>下一页</button>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, paddingTop: 6, color: '#777', fontSize: 11 }}>
                <span>共 {sortedData.length} 项</span>
                <select aria-label={`${title}每页条数`} value={pagination.pageSize} onChange={event => updateUsageChartPage(key, { page: 1, pageSize: Number(event.target.value) })} style={{ ...styles.paginationSelect, padding: '3px 4px', fontSize: 11 }}>
                  {[5, 10, 20].map(size => <option key={size} value={size}>{size}条/页</option>)}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ height: 250 }}><div style={styles.empty}>暂无数据</div></div>
        )}
      </div>
    )
  }

  return (
    <div style={styles.container}>
      {/* 侧边栏 */}
      <aside style={styles.sidebar}>
        <div style={styles.logo}>
          <Key size={28} color="white" />
          <span style={{ color: 'white', fontSize: '18px', fontWeight: 600 }}>授权管理</span>
        </div>

        {/* 项目选择器 */}
        <div style={styles.projectSelector}>
          <label style={styles.projectSelectorLabel}>当前项目</label>
          <select
            value={currentProject?.id || ''}
            onChange={(e) => {
              const selected = projects.find(p => p.id === Number(e.target.value))
              setCurrentProject(selected || null)
              setActiveMenu('license')
            }}
            style={styles.projectSelect}
          >
            {projects.filter(p => !p.disabled).length === 0 && <option value="">暂无可用项目</option>}
            {projects.filter(p => !p.disabled).map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        {/* 一级菜单 */}
        {currentProject && (
          <div style={styles.menuSection}>
            {/* 许可证管理 */}
            <div style={styles.menuGroup}>
              <button
                onClick={() => {
                  setActiveMenu('license')
                  setActiveTab('generate')
                }}
                style={{
                  ...styles.menuButton,
                  backgroundColor: activeMenu === 'license' ? 'rgba(255,255,255,0.15)' : 'transparent',
                  borderLeftColor: activeMenu === 'license' ? '#667eea' : 'transparent'
                }}
              >
                <Key size={18} />
                <span>许可证管理</span>
              </button>

              {/* 二级菜单 */}
              {activeMenu === 'license' && (
                <div style={styles.subMenu}>
                  <button
                    onClick={() => {
                      setActiveMenu('license')
                      setActiveTab('generate')
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'generate' ? 'white' : 'transparent',
                      color: activeTab === 'generate' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    生成许可证
                  </button>
                  <button
                    onClick={() => {
                      setActiveMenu('license')
                      setActiveTab('key_list')
                      loadLicenseKeys()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'key_list' ? 'white' : 'transparent',
                      color: activeTab === 'key_list' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    许可证列表
                  </button>
                </div>
              )}
            </div>

            {/* 软件使用 */}
            <div style={styles.menuGroup}>
              <button
                onClick={() => {
                  setActiveMenu('usage')
                  setActiveTab('usage_list')
                }}
                style={{
                  ...styles.menuButton,
                  backgroundColor: activeMenu === 'usage' ? 'rgba(255,255,255,0.15)' : 'transparent',
                  borderLeftColor: activeMenu === 'usage' ? '#667eea' : 'transparent'
                }}
              >
                <BarChart3 size={18} />
                <span>软件使用</span>
              </button>

              {/* 二级菜单 */}
              {activeMenu === 'usage' && (
                <div style={styles.subMenu}>
                  <button
                    onClick={() => {
                      setActiveMenu('usage')
                      setActiveTab('usage_list')
                      loadStats()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'usage_list' ? 'white' : 'transparent',
                      color: activeTab === 'usage_list' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    使用汇总
                  </button>
                  <button
                    onClick={() => {
                      setActiveMenu('usage')
                      setActiveTab('usage_anonymous')
                      loadAnonymousReports()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'usage_anonymous' ? 'white' : 'transparent',
                      color: activeTab === 'usage_anonymous' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    匿名使用记录
                  </button>
                  <button
                    onClick={() => {
                      setActiveMenu('usage')
                      setActiveTab('usage_detail')
                      loadUsageDetail()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'usage_detail' ? 'white' : 'transparent',
                      color: activeTab === 'usage_detail' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    使用明细
                  </button>
                </div>
              )}
            </div>

            {/* 数据统计 */}
            <div style={styles.menuGroup}>
              <button
                onClick={() => {
                  setActiveMenu('stats')
                  setActiveTab('usage_stats')
                }}
                style={{
                  ...styles.menuButton,
                  backgroundColor: activeMenu === 'stats' ? 'rgba(255,255,255,0.15)' : 'transparent',
                  borderLeftColor: activeMenu === 'stats' ? '#667eea' : 'transparent'
                }}
              >
                <BarChart3 size={18} />
                <span>数据统计</span>
              </button>

              {/* 二级菜单 */}
              {activeMenu === 'stats' && (
                <div style={styles.subMenu}>
                  <button
                    onClick={() => {
                      setActiveMenu('stats')
                      setActiveTab('usage_stats')
                      loadStats()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'usage_stats' ? 'white' : 'transparent',
                      color: activeTab === 'usage_stats' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    使用统计
                  </button>
                  <button
                    onClick={() => {
                      setActiveMenu('stats')
                      setActiveTab('keys_stats')
                      loadKeysStats()
                    }}
                    style={{
                      ...styles.subMenuItem,
                      backgroundColor: activeTab === 'keys_stats' ? 'white' : 'transparent',
                      color: activeTab === 'keys_stats' ? '#667eea' : 'rgba(255,255,255,0.7)'
                    }}
                  >
                    许可证统计
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div style={styles.bottom}>
          <button
            onClick={() => { setActiveTab('projects'); loadProjects(); }}
            style={styles.navItem}
          >
            <Folder size={20} />
            <span>项目管理</span>
          </button>
          <button
            onClick={() => setShowPasswordModal(true)}
            style={styles.navItem}
          >
            <span>修改密码</span>
          </button>
          <button
            onClick={onLogout}
            style={styles.navItem}
          >
            <LogOut size={20} />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      {/* 主内容 */}
      <main style={styles.main}>
        {!currentProject && (
          <div style={styles.content}>
            <h2 style={styles.pageTitle}>欢迎使用授权管理系统</h2>
            <div style={styles.card}>
              <div style={styles.cardContent}>
                <div style={styles.empty}>
                  <p>暂无项目，请先在"项目管理"中创建项目</p>
                  <button onClick={() => loadProjects()} style={styles.addButton}>
                    <RefreshCw size={18} />
                    <span>刷新项目列表</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {currentProject && activeTab === 'generate' && (
          <div style={styles.content}>
            <h2 style={styles.pageTitle}>生成许可证</h2>

            <div style={styles.card}>
              <div style={styles.cardHeader}>
                <h3 style={styles.cardTitle}>授权类型</h3>
              </div>
              <div style={styles.cardContent}>
                <div style={styles.typeSelector}>
                  <button
                    onClick={() => setLicenseType('year')}
                    style={{
                      ...styles.typeButton,
                      backgroundColor: licenseType === 'year' ? '#667eea' : '#f5f5f5',
                      color: licenseType === 'year' ? 'white' : '#333'
                    }}
                  >
                    年度授权
                  </button>
                  <button
                    onClick={() => setLicenseType('permanent')}
                    style={{
                      ...styles.typeButton,
                      backgroundColor: licenseType === 'permanent' ? '#667eea' : '#f5f5f5',
                      color: licenseType === 'permanent' ? 'white' : '#333'
                    }}
                  >
                    永久授权
                  </button>
                  <button
                    onClick={() => setLicenseType('custom')}
                    style={{
                      ...styles.typeButton,
                      backgroundColor: licenseType === 'custom' ? '#667eea' : '#f5f5f5',
                      color: licenseType === 'custom' ? 'white' : '#333'
                    }}
                  >
                    自定义
                  </button>
                </div>

                {/* 自定义到期时间 */}
                {licenseType === 'custom' && (
                  <div style={styles.field}>
                    <label style={styles.label}>到期时间</label>
                    <input
                      type="datetime-local"
                      value={customExpiry}
                      onChange={(e) => setCustomExpiry(e.target.value)}
                      style={styles.filterInput}
                    />
                  </div>
                )}

                <button
                  onClick={generateKey}
                  disabled={isGenerating || (licenseType === 'custom' && !customExpiry)}
                  style={styles.generateButton}
                >
                  {isGenerating ? <RefreshCw size={20} className="spin" /> : <Plus size={20} />}
                  <span>{isGenerating ? '生成中...' : '生成许可证'}</span>
                </button>

                {error && (
                  <div style={styles.error}>{error}</div>
                )}

                {generatedKey && (
                  <div style={styles.resultBox}>
                    <div style={{ marginBottom: '16px' }}>
                      <div style={styles.resultLabel}>许可证（短格式）：</div>
                      <div style={styles.resultKey}>
                        <code style={{ fontSize: '18px', letterSpacing: '1px' }}>{generatedLicenseKey}</code>
                        <button onClick={() => { copyToClipboard(generatedLicenseKey); setCopiedLicenseKey(true); setTimeout(() => setCopiedLicenseKey(false), 2000); }} style={styles.copyButton}>
                          {copiedLicenseKey ? <Check size={18} /> : <Copy size={18} />}
                          <span>{copiedLicenseKey ? '已复制' : '复制'}</span>
                        </button>
                      </div>
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <div style={styles.resultLabel}>授权码（JWT格式）：</div>
                      <div style={{ ...styles.resultKey, flexDirection: 'column', alignItems: 'flex-start' }}>
                        <code style={{ fontSize: '13px', wordBreak: 'break-all', lineHeight: '1.6' }}>{generatedKey}</code>
                        <button onClick={copyKey} style={{ ...styles.copyButton, marginTop: '12px' }}>
                          {copiedJwtKey ? <Check size={18} /> : <Copy size={18} />}
                          <span>{copiedJwtKey ? '已复制' : '复制'}</span>
                        </button>
                      </div>
                    </div>

                    <div style={styles.resultHint}>
                      {licenseType === 'year' ? '年度授权，自发放日起1年内有效' :
                       licenseType === 'permanent' ? '永久授权，无有效期限制' :
                       `自定义到期时间: ${customExpiry}`}
                    </div>
                  </div>
                )}

                {/* 解码授权码 */}
                <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px dashed #ddd' }}>
                  <div style={styles.resultLabel}>解码授权码：</div>
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      value={decodeInput}
                      onChange={(e) => setDecodeInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && decodeLicense()}
                      placeholder="输入授权码，如 GLY-xxx.xxx.xxx"
                      style={{ ...styles.input, flex: 1, fontFamily: 'monospace', fontSize: '14px' }}
                    />
                    <button onClick={decodeLicense} style={styles.copyButton}>
                      <RefreshCw size={18} />
                      <span>解码</span>
                    </button>
                  </div>

                  {decodeError && (
                    <div style={styles.error}>{decodeError}</div>
                  )}

                  {decodeResult && (
                    <div style={styles.resultBox}>
                      <div style={styles.resultLabel}>解码结果：</div>
                      <div style={{ background: 'white', padding: '18px 24px', borderRadius: '8px', border: '1px solid #ddd' }}>
                        <div style={{ marginBottom: '12px' }}>
                          <span style={{ fontSize: '14px', color: '#888' }}>激活时间：</span>
                          <span style={{ marginLeft: '8px', fontSize: '15px', fontWeight: 600 }}>
                            {decodeResult.start_at || '-'}
                          </span>
                        </div>
                        <div style={{ marginBottom: '12px' }}>
                          <span style={{ fontSize: '14px', color: '#888' }}>过期时间：</span>
                          <span style={{ marginLeft: '8px', fontSize: '15px', fontWeight: 600 }}>
                            {decodeResult.expDate}
                          </span>
                        </div>
                        <div style={{ marginBottom: '12px' }}>
                          <span style={{ fontSize: '14px', color: '#888' }}>授权类型：</span>
                          <span style={{
                            marginLeft: '8px',
                            fontSize: '15px',
                            fontWeight: 600,
                            color: decodeResult.isPermanent ? '#667eea' : '#333'
                          }}>
                            {decodeResult.isPermanent ? '永久授权' : '临时授权'}
                          </span>
                          {!decodeResult.isPermanent && (
                            <span style={{
                              marginLeft: '12px',
                              padding: '4px 10px',
                              borderRadius: '12px',
                              fontSize: '12px',
                              fontWeight: 500,
                              backgroundColor: decodeResult.isExpired ? '#fee' : '#efe',
                              color: decodeResult.isExpired ? '#e53e3e' : '#38a169'
                            }}>
                              {decodeResult.isExpired ? '已过期' : '有效'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 离线授权签发（网络隔绝环境） */}
                <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px dashed #ddd' }}>
                  <div style={styles.resultLabel}>离线授权签发（客户电脑无法联网时使用）：</div>
                  <div style={{ fontSize: '13px', color: '#888', marginBottom: '12px', lineHeight: 1.6 }}>
                    让客户在桌面端「序列码认证 → 离线授权」生成申请信息（一段 JSON 文本）发给你，把里面的机器码填到这里，授权类型用上方选择器。签发后下载 JSON 文件发给客户，客户在桌面端「导入授权文件」选中即可；授权包与该机器绑定，拷到其他电脑无法使用。离线授权到期后需重新签发（离线状态无法远程吊销）。
                  </div>
                  <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      value={offlineMachineCode}
                      onChange={(e) => setOfflineMachineCode(e.target.value)}
                      placeholder="客户机器码（64位十六进制）"
                      style={{ ...styles.input, flex: 1, fontFamily: 'monospace', fontSize: '14px' }}
                    />
                    <button
                      onClick={createOfflinePackage}
                      disabled={isCreatingOffline || !offlineMachineCode.trim() || (licenseType === 'custom' && !customExpiry)}
                      style={styles.copyButton}
                    >
                      <Plus size={18} />
                      <span>{isCreatingOffline ? '签发中...' : '签发离线授权包'}</span>
                    </button>
                  </div>

                  {offlineError && (
                    <div style={styles.error}>{offlineError}</div>
                  )}

                  {offlinePackage && (
                    <div style={styles.resultBox}>
                      <div style={styles.resultLabel}>授权包（发给客户保存为文件，如 rtpshark-license.json）：</div>
                      <textarea
                        readOnly
                        value={offlinePackage}
                        style={{ width: '100%', minHeight: '120px', boxSizing: 'border-box', padding: '12px', borderRadius: '8px', border: '1px solid #ddd', fontFamily: 'monospace', fontSize: '12px', lineHeight: 1.6, resize: 'vertical' }}
                      />
                      <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                        <button
                          onClick={() => { copyToClipboard(offlinePackage); setCopiedOffline(true); setTimeout(() => setCopiedOffline(false), 2000); }}
                          style={styles.copyButton}
                        >
                          {copiedOffline ? <Check size={18} /> : <Copy size={18} />}
                          <span>{copiedOffline ? '已复制' : '复制授权包'}</span>
                        </button>
                        <button onClick={downloadOfflinePackage} style={styles.copyButton}>
                          <span>下载 JSON 文件</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'usage_stats' && currentProject && (
          <div style={styles.content}>
            <h2 style={styles.pageTitle}>使用统计</h2>

            {error && <div style={styles.error}>{error}</div>}

            {isLoadingStats ? (
              <div style={styles.loading}>加载中...</div>
            ) : stats ? (
              <>
                {/* 授权来源切换：离线签发的机器单独统计，与是否联网补报无关 */}
                <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                  {([
                    ['all', '全部', (stats.total_by_source?.online || 0) + (stats.total_by_source?.offline || 0)],
                    ['online', '在线授权', stats.total_by_source?.online || 0],
                    ['offline', '离线授权', stats.total_by_source?.offline || 0],
                  ] as const).map(([value, label, count]) => (
                    <button
                      key={value}
                      onClick={() => setUsageSource(value)}
                      style={{
                        padding: '8px 16px',
                        borderRadius: 6,
                        border: `1px solid ${usageSourceFilter === value ? '#667eea' : '#e0e0e0'}`,
                        background: usageSourceFilter === value ? '#667eea' : '#fff',
                        color: usageSourceFilter === value ? '#fff' : '#333',
                        cursor: 'pointer',
                        fontSize: 13
                      }}
                    >
                      {label}（{count}）
                    </button>
                  ))}
                </div>

                {/* 概览卡片 */}
                <div style={styles.statsGrid}>
                  <div style={styles.statCard}>
                    <div style={styles.statValue}>{stats.total_machines || 0}</div>
                    <div style={styles.statLabel}>{usageSourceFilter === 'offline' ? '离线授权机器数' : usageSourceFilter === 'online' ? '在线授权机器数' : '总机器数'}</div>
                  </div>
                  <div style={styles.statCard}>
                    <div style={styles.statValue}>{stats.by_country?.length || 0}</div>
                    <div style={styles.statLabel}>覆盖国家</div>
                  </div>
                  <div style={styles.statCard}>
                    <div style={styles.statValue}>{stats.by_region?.length || 0}</div>
                    <div style={styles.statLabel}>覆盖省份</div>
                  </div>
                </div>

                {/* 地点统计 - 同一行 */}
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {renderUsageChart('按国家/地区统计', 'country', stats.by_country)}
                  {renderUsageChart('按省份统计', 'region', stats.by_region)}
                  {renderUsageChart('按城市统计', 'city', stats.by_city)}
                </div>

                {/* 系统统计 - 同一行 */}
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {renderUsageChart('按版本统计', 'app_version', stats.by_app_version)}
                  {renderUsageChart(
                    '按操作系统统计',
                    'os',
                    selectedOsFamily
                      ? (stats.by_os || []).find((item: any) => item.name === selectedOsFamily)?.versions || []
                      : stats.by_os,
                    selectedOsFamily ? undefined : (item: any) => {
                      if (item.versions?.length) {
                        setSelectedOsFamily(item.name)
                        updateUsageChartPage('os', { page: 1 })
                      }
                    },
                    selectedOsFamily ? () => setSelectedOsFamily(null) : undefined,
                    selectedOsFamily ? `按操作系统统计 - ${selectedOsFamily} 版本明细` : undefined
                  )}
                </div>

                {/* 最近使用记录 */}
                <div style={styles.card}>
                  <div style={styles.cardHeader}>
                    <h3 style={styles.cardTitle}>最近使用记录</h3>
                  </div>
                  <div style={styles.cardContent}>
                    {stats.recent_records?.length > 0 ? (
                      <div style={styles.tableContainer}><table style={styles.table}>
                        <thead>
                          <tr>
                            <th style={styles.th}>机器码</th>
                            <th style={styles.th}>IP</th>
                            <th style={styles.th}>位置</th>
                            <th style={styles.th}>来源</th>
                            <th style={styles.th}>更新时间</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.recent_records.slice(0, 20).map((record: any, index: number) => (
                            <tr key={index} style={styles.tr}>
                              <td style={styles.td}><TableLongText value={record.machine_code || '-'} /></td>
                              <td style={styles.td}>{record.public_ip || '-'}</td>
                              <td style={styles.td}>{[record.country, record.region, record.city].filter(Boolean).join(' ') || '-'}</td>
                              <td style={styles.td}>
                                <span style={{
                                  ...styles.badge,
                                  backgroundColor: record.source === 'offline' ? '#fff7ed' : '#eef',
                                  color: record.source === 'offline' ? '#f97316' : '#3182ce'
                                }}>
                                  {record.source === 'offline' ? '离线' : '在线'}
                                </span>
                              </td>
                              <td style={styles.td}>{record.updated_at || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    ) : (
                      <div style={styles.empty}>暂无数据</div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div style={styles.empty}>点击"使用统计"加载数据</div>
            )}
          </div>
        )}

        {activeTab === 'usage_list' && currentProject && (
          <div style={styles.content}>
            <div style={styles.contentHeader}>
              <h2 style={styles.pageTitle}>使用汇总</h2>
            </div>
            <div style={{ ...styles.card, marginBottom: 24 }}>
              <div style={{ padding: '20px 24px', borderBottom: '1px solid #eee' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <span style={{ fontSize: 15, fontWeight: 600, color: '#1a1a1a' }}>数据筛选</span>
                  <button
                    onClick={() => setUsageListFilter({ machine_code: '', ip: '', country: '', region: '', city: '' })}
                    style={{ fontSize: 13, color: '#667eea', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px' }}
                  >
                    重置
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>机器码</label>
                    <input
                      type="text"
                      placeholder="搜索机器码..."
                      value={usageListFilter.machine_code}
                      onChange={(e) => setUsageListFilter({ ...usageListFilter, machine_code: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>IP地址</label>
                    <input
                      type="text"
                      placeholder="搜索IP地址..."
                      value={usageListFilter.ip}
                      onChange={(e) => setUsageListFilter({ ...usageListFilter, ip: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>国家</label>
                    <input
                      type="text"
                      placeholder="搜索国家..."
                      value={usageListFilter.country}
                      onChange={(e) => setUsageListFilter({ ...usageListFilter, country: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>省份</label>
                    <input
                      type="text"
                      placeholder="搜索省份..."
                      value={usageListFilter.region}
                      onChange={(e) => setUsageListFilter({ ...usageListFilter, region: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>城市</label>
                    <input
                      type="text"
                      placeholder="搜索城市..."
                      value={usageListFilter.city}
                      onChange={(e) => setUsageListFilter({ ...usageListFilter, city: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                </div>
              </div>
              <div style={styles.cardContent}>
                {stats?.recent_records?.length > 0 ? (
                  <>
                    <div style={styles.tableContainer}><table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>机器码</th>
                          <th style={styles.th}>IP地址</th>
                          <th style={styles.th}>国家</th>
                          <th style={styles.th}>省份</th>
                          <th style={styles.th}>城市</th>
                          <th style={styles.th}>操作系统</th>
                          <th style={styles.th}>系统版本</th>
                          <th style={styles.th}>来源</th>
                          <th style={styles.th}>更新时间</th>
                          <th style={styles.th}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recent_records
                          .filter((r: any) => {
                            const f = usageListFilter
                            return (!f.machine_code || r.machine_code.includes(f.machine_code)) &&
                                   (!f.ip || r.public_ip.includes(f.ip)) &&
                                   (!f.country || (r.country && r.country.includes(f.country))) &&
                                   (!f.region || (r.region && r.region.includes(f.region))) &&
                                   (!f.city || (r.city && r.city.includes(f.city)))
                          })
                          .slice(0, 50).map((record: any, index: number) => (
                          <tr key={index} style={styles.tr}>
                            <td style={styles.td}><TableLongText value={record.machine_code || '-'} /></td>
                            <td style={styles.td}>{record.public_ip}</td>
                            <td style={styles.td}>{record.country}</td>
                            <td style={styles.td}>{record.region}</td>
                            <td style={styles.td}>{record.city}</td>
                            <td style={styles.td}>{record.os_name || '-'}</td>
                            <td style={styles.td}>{record.os_version || '-'}</td>
                            <td style={styles.td}>
                              <span style={{
                                ...styles.badge,
                                backgroundColor: record.source === 'offline' ? '#fff7ed' : '#eef',
                                color: record.source === 'offline' ? '#f97316' : '#3182ce'
                              }}>
                                {record.source === 'offline' ? '离线' : '在线'}
                              </span>
                            </td>
                            <td style={styles.td}>{record.updated_at}</td>
                            <td style={styles.td}>
                              <button
                                onClick={() => deleteUsageRecord(record.machine_code)}
                                style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}
                                title="删除"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                      </div>
                    <div style={styles.pagination}>
                      <div style={styles.paginationInfo}>
                        <span>每页</span>
                        <select
                          value={usageListPageSize}
                          onChange={(e) => { const newSize = Number(e.target.value); setUsageListPageSize(newSize); setUsageListPage(1); loadStats(1, newSize) }}
                          style={styles.paginationSelect}
                        >
                          <option value={10}>10 条</option>
                          <option value={20}>20 条</option>
                          <option value={50}>50 条</option>
                          <option value={100}>100 条</option>
                        </select>
                        <span>共 {usageListTotal} 条</span>
                      </div>
                      <div style={styles.paginationControls}>
                        <button
                          onClick={() => loadStats(usageListPage - 1)}
                          disabled={usageListPage <= 1}
                          style={usageListPage <= 1 ? styles.paginationButtonDisabled : styles.paginationButton}
                        >上一页</button>
                        <span style={styles.paginationText}>第 {usageListPage}/{Math.ceil(usageListTotal / usageListPageSize) || 1} 页</span>
                        <button
                          onClick={() => loadStats(usageListPage + 1)}
                          disabled={usageListPage >= Math.ceil(usageListTotal / usageListPageSize)}
                          style={usageListPage >= Math.ceil(usageListTotal / usageListPageSize) ? styles.paginationButtonDisabled : styles.paginationButton}
                        >下一页</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div style={styles.empty}>暂无数据</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'usage_anonymous' && currentProject && (
          <div style={styles.content}>
            <div style={styles.contentHeader}>
              <h2 style={styles.pageTitle}>匿名使用记录（{anonymousReportTotal}）</h2>
              <button onClick={loadAnonymousReports} style={styles.primaryButton}>刷新</button>
            </div>
            <div style={styles.card}>
              <div style={styles.tableContainer}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>公网 IP</th><th style={styles.th}>国家</th><th style={styles.th}>省/州</th>
                      <th style={styles.th}>城市</th><th style={styles.th}>应用版本</th><th style={styles.th}>系统</th><th style={styles.th}>上报时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anonymousReports.map((report) => (
                      <tr key={report.id}>
                        <td style={styles.td}>{report.public_ip || '-'}</td><td style={styles.td}>{report.country || '-'}</td>
                        <td style={styles.td}>{report.region || '-'}</td><td style={styles.td}>{report.city || '-'}</td>
                        <td style={styles.td}>{report.app_version || '-'}</td><td style={styles.td}>{[report.os_name, report.os_version].filter(Boolean).join(' ') || '-'}</td>
                        <td style={styles.td}>{report.reported_at || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {anonymousReports.length === 0 && <div style={styles.empty}>暂无匿名上报记录</div>}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'usage_detail' && currentProject && (
          <div style={styles.content}>
            <div style={styles.contentHeader}>
              <h2 style={styles.pageTitle}>使用明细</h2>
            </div>
            <div style={{ ...styles.card, marginBottom: 24 }}>
              <div style={{ padding: '20px 24px', borderBottom: '1px solid #eee' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <span style={{ fontSize: 15, fontWeight: 600, color: '#1a1a1a' }}>数据筛选</span>
                  <button
                    onClick={() => setUsageDetailFilter({ machine_code: '', ip: '', country: '', region: '', city: '' })}
                    style={{ fontSize: 13, color: '#667eea', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px' }}
                  >
                    重置
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>机器码</label>
                    <input
                      type="text"
                      placeholder="搜索机器码..."
                      value={usageDetailFilter.machine_code}
                      onChange={(e) => setUsageDetailFilter({ ...usageDetailFilter, machine_code: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>IP地址</label>
                    <input
                      type="text"
                      placeholder="搜索IP地址..."
                      value={usageDetailFilter.ip}
                      onChange={(e) => setUsageDetailFilter({ ...usageDetailFilter, ip: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>国家</label>
                    <input
                      type="text"
                      placeholder="搜索国家..."
                      value={usageDetailFilter.country}
                      onChange={(e) => setUsageDetailFilter({ ...usageDetailFilter, country: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>省份</label>
                    <input
                      type="text"
                      placeholder="搜索省份..."
                      value={usageDetailFilter.region}
                      onChange={(e) => setUsageDetailFilter({ ...usageDetailFilter, region: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#666', marginBottom: 6 }}>城市</label>
                    <input
                      type="text"
                      placeholder="搜索城市..."
                      value={usageDetailFilter.city}
                      onChange={(e) => setUsageDetailFilter({ ...usageDetailFilter, city: e.target.value })}
                      style={styles.filterInput}
                    />
                  </div>
                </div>
              </div>
              <div style={styles.cardContent}>
                {isLoadingDetail ? (
                  <div style={styles.loading}>加载中...</div>
                ) : usageDetail.length > 0 ? (
                  <>
                    <div style={styles.tableContainer}><table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>ID</th>
                          <th style={styles.th}>机器码</th>
                          <th style={styles.th}>IP地址</th>
                          <th style={styles.th}>国家</th>
                          <th style={styles.th}>省份</th>
                          <th style={styles.th}>城市</th>
                          <th style={styles.th}>操作系统</th>
                          <th style={styles.th}>系统版本</th>
                          <th style={styles.th}>变更时间</th>
                          <th style={styles.th}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usageDetail
                          .filter((r: any) => {
                            const f = usageDetailFilter
                            return (!f.machine_code || r.machine_code.includes(f.machine_code)) &&
                                   (!f.ip || r.public_ip.includes(f.ip)) &&
                                   (!f.country || (r.country && r.country.includes(f.country))) &&
                                   (!f.region || (r.region && r.region.includes(f.region))) &&
                                   (!f.city || (r.city && r.city.includes(f.city)))
                          })
                          .map((record: any, index: number) => (
                          <tr key={index} style={styles.tr}>
                            <td style={styles.td}>{record.id}</td>
                            <td style={styles.td}><TableLongText value={record.machine_code || '-'} /></td>
                            <td style={styles.td}>{record.public_ip}</td>
                            <td style={styles.td}>{record.country}</td>
                            <td style={styles.td}>{record.region}</td>
                            <td style={styles.td}>{record.city}</td>
                            <td style={styles.td}>{record.os_name || '-'}</td>
                            <td style={styles.td}>{record.os_version || '-'}</td>
                            <td style={styles.td}>{record.changed_at}</td>
                            <td style={styles.td}>
                              <button
                                onClick={() => deleteUsageDetail(record.id)}
                                style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}
                                title="删除"
                              >
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                      </div>
                    <div style={styles.pagination}>
                      <div style={styles.paginationInfo}>
                        <span>每页</span>
                        <select
                          value={usageDetailPageSize}
                          onChange={(e) => { const newSize = Number(e.target.value); setUsageDetailPageSize(newSize); setUsageDetailPage(1); loadUsageDetail(1, newSize) }}
                          style={styles.paginationSelect}
                        >
                          <option value={10}>10 条</option>
                          <option value={20}>20 条</option>
                          <option value={50}>50 条</option>
                          <option value={100}>100 条</option>
                        </select>
                        <span>共 {usageDetailTotal} 条</span>
                      </div>
                      <div style={styles.paginationControls}>
                        <button
                          onClick={() => loadUsageDetail(usageDetailPage - 1)}
                          disabled={usageDetailPage <= 1}
                          style={usageDetailPage <= 1 ? styles.paginationButtonDisabled : styles.paginationButton}
                        >上一页</button>
                        <span style={styles.paginationText}>第 {usageDetailPage}/{Math.ceil(usageDetailTotal / usageDetailPageSize) || 1} 页</span>
                        <button
                          onClick={() => loadUsageDetail(usageDetailPage + 1)}
                          disabled={usageDetailPage >= Math.ceil(usageDetailTotal / usageDetailPageSize)}
                          style={usageDetailPage >= Math.ceil(usageDetailTotal / usageDetailPageSize) ? styles.paginationButtonDisabled : styles.paginationButton}
                        >下一页</button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div style={styles.empty}>暂无数据</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'projects' && (
          <div style={styles.content}>
            <div style={styles.contentHeader}>
              <h2 style={styles.pageTitle}>项目管理</h2>
              <button onClick={() => openProjectModal()} style={styles.addButton}>
                <Plus size={18} />
                <span>新增项目</span>
              </button>
            </div>

            {error && <div style={styles.error}>{error}</div>}

            {isLoadingProjects ? (
              <div style={styles.loading}>加载中...</div>
            ) : (
              <div style={styles.card}>
                <div style={styles.cardContent}>
                  {projects.length > 0 ? (
                    <div style={styles.tableContainer}><table style={styles.table}>
                      <thead>
                        <tr>
                          <th style={styles.th}>名称</th>
                          <th style={styles.th}>编码</th>
                          <th style={styles.th}>状态</th>
                          <th style={styles.th}>创建时间</th>
                          <th style={styles.th}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projects.map((p) => (
                          <tr key={p.id} style={styles.tr}>
                            <td style={styles.td}><TableLongText value={p.name} /></td>
                            <td style={styles.td}>
                              <code title={p.code} style={styles.code}>{p.code}</code>
                            </td>
                            <td style={styles.td}>
                              <span style={{
                                ...styles.badge,
                                backgroundColor: p.disabled ? '#fee' : '#efe',
                                color: p.disabled ? '#e53e3e' : '#38a169'
                              }}>
                                {p.disabled ? '已禁用' : '启用'}
                              </span>
                            </td>
                            <td style={styles.td}>{p.created_at}</td>
                            <td style={styles.td}>
                              <div style={styles.actions}>
                                <button
                                  onClick={() => openProjectModal(p)}
                                  style={styles.actionButton}
                                  title="编辑"
                                >
                                  <Edit2 size={16} />
                                </button>
                                <button
                                  onClick={() => deleteProject(p)}
                                  style={{ ...styles.actionButton, color: '#e53e3e' }}
                                  title="删除"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                      </div>
                  ) : (
                    <div style={styles.empty}>暂无项目，点击"新增项目"添加</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'key_list' && currentProject && (
          <div style={styles.content}>
            <h2 style={styles.pageTitle}>许可证列表</h2>

            {error && <div style={styles.error}>{error}</div>}

            {isLoadingKeys ? (
              <div style={styles.loading}>加载中...</div>
            ) : (
              <div style={styles.card}>
                <div style={{ padding: '16px', borderBottom: '1px solid #eee', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="搜索许可证、机器码..."
                    value={keysSearch}
                    onChange={(e) => setKeysSearch(e.target.value)}
                    style={{ ...styles.filterInput, width: '200px' }}
                  />
                  <select
                    value={keysTypeFilter}
                    onChange={(e) => setKeysTypeFilter(e.target.value)}
                    style={{ ...styles.filterInput, width: '120px' }}
                  >
                    <option value="">全部类型</option>
                    <option value="year">年度</option>
                    <option value="permanent">永久</option>
                    <option value="custom">自定义</option>
                    <option value="trial">试用</option>
                  </select>
                  <select
                    value={keysStatusFilter}
                    onChange={(e) => setKeysStatusFilter(e.target.value)}
                    style={{ ...styles.filterInput, width: '120px' }}
                  >
                    <option value="">全部状态</option>
                    <option value="bound">已激活</option>
                    <option value="unbound">未激活</option>
                    <option value="revoked">已撤销</option>
                  </select>
                  <select
                    value={keysSourceFilter}
                    onChange={(e) => setKeysSourceFilter(e.target.value)}
                    style={{ ...styles.filterInput, width: '120px' }}
                  >
                    <option value="">全部来源</option>
                    <option value="online">在线激活</option>
                    <option value="offline">离线签发</option>
                  </select>
                  <button
                    onClick={() => { setKeysSearch(''); setKeysTypeFilter(''); setKeysStatusFilter(''); setKeysSourceFilter('') }}
                    style={{ padding: '10px 16px', border: '1px solid #e0e0e0', borderRadius: 6, background: '#fff', cursor: 'pointer', fontSize: 13 }}
                  >
                    重置
                  </button>
                </div>
                <div style={styles.cardContent}>
                  {licenseKeys.filter(k => {
                    const matchSearch = !keysSearch ||
                      k.license_key?.toLowerCase().includes(keysSearch.toLowerCase()) ||
                      k.machine_code?.toLowerCase().includes(keysSearch.toLowerCase())
                    const matchType = !keysTypeFilter || k.license_type === keysTypeFilter
                    const matchSource = !keysSourceFilter || (k.source || 'online') === keysSourceFilter
                    let matchStatus = true
                    if (keysStatusFilter === 'bound') matchStatus = k.bound && !k.revoked
                    else if (keysStatusFilter === 'unbound') matchStatus = !k.bound && !k.revoked
                    else if (keysStatusFilter === 'revoked') matchStatus = k.revoked
                    return matchSearch && matchType && matchSource && matchStatus
                  }).length > 0 ? (
                    <>
                      <div style={styles.tableContainer}><table style={styles.table}>
                        <thead>
                          <tr>
                            <th style={styles.th}>许可证</th>
                            <th style={styles.th}>类型</th>
                            <th style={styles.th}>来源</th>
                            <th style={styles.th}>状态</th>
                            <th style={styles.th}>绑定机器</th>
                            <th style={styles.th}>到期时间</th>
                            <th style={styles.th}>是否过期</th>
                            <th style={styles.th}>操作</th>
                          </tr>
                      </thead>
                      <tbody>
                        {licenseKeys.filter(k => {
                          const matchSearch = !keysSearch ||
                            k.license_key?.toLowerCase().includes(keysSearch.toLowerCase()) ||
                            k.machine_code?.toLowerCase().includes(keysSearch.toLowerCase())
                          const matchType = !keysTypeFilter || k.license_type === keysTypeFilter
                          const matchSource = !keysSourceFilter || (k.source || 'online') === keysSourceFilter
                          let matchStatus = true
                          if (keysStatusFilter === 'bound') matchStatus = k.bound && !k.revoked
                          else if (keysStatusFilter === 'unbound') matchStatus = !k.bound && !k.revoked
                          else if (keysStatusFilter === 'revoked') matchStatus = k.revoked
                          return matchSearch && matchType && matchSource && matchStatus
                        }).map((k) => (
                          <tr key={k.id} style={styles.tr}>
                            <td style={styles.td}>
                              <code title={k.license_key} style={{ ...styles.code, display: 'block', overflowX: 'auto', whiteSpace: 'nowrap', userSelect: 'text' }}>{k.license_key}</code>
                            </td>
                            <td style={styles.td}>
                              {k.license_type === 'year' ? '年度' : k.license_type === 'permanent' ? '永久' : k.license_type === 'custom' ? '自定义' : k.license_type === 'trial' ? '试用' : k.license_type}
                            </td>
                            <td style={styles.td}>
                              <span style={{
                                ...styles.badge,
                                backgroundColor: k.source === 'offline' ? '#fff7ed' : '#eef',
                                color: k.source === 'offline' ? '#f97316' : '#3182ce'
                              }}>
                                {k.source === 'offline' ? '离线签发' : '在线激活'}
                              </span>
                            </td>
                            <td style={styles.td}>
                              <span style={{
                                ...styles.badge,
                                backgroundColor: k.revoked ? '#fee' : k.bound ? '#efe' : '#eef',
                                color: k.revoked ? '#e53e3e' : k.bound ? '#38a169' : '#3182ce'
                              }}>
                                {k.revoked ? '已撤销' : k.bound ? '已激活' : '未激活'}
                              </span>
                            </td>
                            <td style={styles.td}>
                              <span title={k.machine_code || '-'} style={styles.tableLongText}>
                                {k.machine_code || '-'}
                              </span>
                            </td>
                            <td style={styles.td}>{k.expires_at || '-'}</td>
                            <td style={styles.td}>
                              {k.expires_at ? (
                                new Date(k.expires_at) < new Date() ? (
                                  <span style={{ color: '#e53e3e' }}>已过期</span>
                                ) : (
                                  <span style={{ color: '#38a169' }}>有效</span>
                                )
                              ) : (
                                <span style={{ color: '#667eea' }}>永久</span>
                              )}
                            </td>
                            <td style={styles.td}>
                              <div style={styles.actions}>
                                <button
                                  onClick={() => openLicenseDetail(k)}
                                  style={{ ...styles.actionButton, color: '#667eea' }}
                                  title="查看详情"
                                >
                                  <Edit2 size={16} />
                                </button>
                                {!k.revoked && k.bound && (
                                  <button
                                    onClick={() => unbindLicenseKey(k.license_key)}
                                    style={{ ...styles.actionButton, color: '#f97316' }}
                                    title="解绑"
                                  >
                                    <RefreshCw size={16} />
                                  </button>
                                )}
                                {!k.revoked && (
                                  <button
                                    onClick={() => revokeLicenseKey(k.license_key)}
                                    style={{ ...styles.actionButton, color: '#e53e3e' }}
                                    title="撤销"
                                  >
                                    <X size={16} />
                                  </button>
                                )}
                                <button
                                  onClick={() => deleteLicenseKey(k.id)}
                                  style={{ ...styles.actionButton, color: '#ef4444' }}
                                  title="删除"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                      </div>
                    <div style={styles.pagination}>
                      <div style={styles.paginationInfo}>
                        <span>每页</span>
                        <select
                          value={keysPageSize}
                          onChange={(e) => { const newSize = Number(e.target.value); setKeysPageSize(newSize); loadLicenseKeys(1, newSize) }}
                          style={styles.paginationSelect}
                        >
                          <option value={10}>10 条</option>
                          <option value={20}>20 条</option>
                          <option value={50}>50 条</option>
                          <option value={100}>100 条</option>
                        </select>
                        <span>共 {keysTotal} 条</span>
                      </div>
                      <div style={styles.paginationControls}>
                        <button
                          onClick={() => loadLicenseKeys(keysPage - 1)}
                          disabled={keysPage <= 1}
                          style={keysPage <= 1 ? styles.paginationButtonDisabled : styles.paginationButton}
                        >上一页</button>
                        <span style={styles.paginationText}>第 {keysPage}/{Math.ceil(keysTotal / keysPageSize) || 1} 页</span>
                        <button
                          onClick={() => loadLicenseKeys(keysPage + 1)}
                          disabled={keysPage >= Math.ceil(keysTotal / keysPageSize)}
                          style={keysPage >= Math.ceil(keysTotal / keysPageSize) ? styles.paginationButtonDisabled : styles.paginationButton}
                        >下一页</button>
                      </div>
                    </div>
                    </>
                  ) : (
                    <div style={styles.empty}>暂无许可证，点击"生成许可证"创建</div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'keys_stats' && currentProject && (
          <div style={styles.content}>
            <h2 style={styles.pageTitle}>许可证统计</h2>

            {keysStats && (
              <div style={styles.statsGrid}>
                <div style={styles.statCard}>
                  <div style={styles.statValue}>{keysStats.total || 0}</div>
                  <div style={styles.statLabel}>总许可证</div>
                </div>
                <div style={styles.statCard}>
                  <div style={styles.statValue}>{keysStats.activated || 0}</div>
                  <div style={styles.statLabel}>已激活</div>
                </div>
                <div style={styles.statCard}>
                  <div style={styles.statValue}>{keysStats.revoked || 0}</div>
                  <div style={styles.statLabel}>已撤销</div>
                </div>
                <div style={styles.statCard}>
                  <div style={styles.statValue}>{keysStats.by_source?.find((s: any) => (s.source || 'online') === 'offline')?.count || 0}</div>
                  <div style={styles.statLabel}>离线签发</div>
                </div>
              </div>
            )}

            {keysStats?.by_type && keysStats.by_type.length > 0 && (
              <div style={styles.card}>
                <div style={styles.cardHeader}>
                  <h3 style={styles.cardTitle}>按类型统计</h3>
                </div>
                <div style={styles.cardContent}>
                  <div style={styles.tableContainer}><table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>类型</th>
                        <th style={styles.th}>数量</th>
                      </tr>
                    </thead>
                    <tbody>
                      {keysStats.by_type.map((item: any, index: number) => (
                        <tr key={index} style={styles.tr}>
                          <td style={styles.td}>
                            {item.type === 'year' ? '年度' : item.type === 'permanent' ? '永久' : item.type === 'custom' ? '自定义' : item.type === 'trial' ? '试用' : item.type}
                          </td>
                          <td style={styles.td}>{item.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 修改密码弹窗 */}
      {showPasswordModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>修改密码</h3>
            <div style={styles.modalContent}>
              <input
                type="password"
                placeholder="当前密码"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={styles.modalInput}
              />
              <input
                type="password"
                placeholder="新密码"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={styles.modalInput}
              />
              {passwordError && <div style={styles.error}>{passwordError}</div>}
            </div>
            <div style={styles.modalFooter}>
              <button onClick={() => setShowPasswordModal(false)} style={styles.cancelButton}>取消</button>
              <button onClick={changePassword} style={styles.confirmButton}>确认</button>
            </div>
          </div>
        </div>
      )}

      {/* 项目管理弹窗 */}
      {showProjectModal && (
        <div style={styles.modalOverlay}>
          <div style={styles.modal}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>{editingProject ? '编辑项目' : '新增项目'}</h3>
              <button onClick={closeProjectModal} style={styles.closeButton}>
                <X size={20} />
              </button>
            </div>
            <div style={styles.modalContent}>
              <div style={styles.formField}>
                <label style={styles.formLabel}>名称</label>
                <input
                  type="text"
                  placeholder="请输入项目名称"
                  value={projectForm.name}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  style={styles.modalInput}
                />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>编码</label>
                <input
                  type="text"
                  placeholder="请输入项目编码"
                  value={projectForm.code}
                  onChange={(e) => setProjectForm({ ...projectForm, code: e.target.value })}
                  style={styles.modalInput}
                />
              </div>
              <div style={styles.formField}>
                <label style={styles.formLabel}>
                  <input
                    type="checkbox"
                    checked={projectForm.disabled}
                    onChange={(e) => setProjectForm({ ...projectForm, disabled: e.target.checked })}
                    style={styles.checkbox}
                  />
                  禁用该项目
                </label>
              </div>
              {projectError && <div style={styles.error}>{projectError}</div>}
            </div>
            <div style={styles.modalFooter}>
              <button onClick={closeProjectModal} style={styles.cancelButton}>取消</button>
              <button onClick={saveProject} style={styles.confirmButton}>保存</button>
            </div>
          </div>
        </div>
      )}

      {/* 许可证详情弹窗 */}
      {showLicenseDetailModal && licenseDetail && (
        <div style={styles.modalOverlay}>
          <div style={{ ...styles.modal, width: '700px', maxWidth: '90vw' }}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>许可证详情</h3>
              <button onClick={() => setShowLicenseDetailModal(false)} style={styles.closeButton}>
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: '24px' }}>
              {/* 许可证卡片 */}
              <div style={{
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                borderRadius: '12px',
                padding: '24px',
                color: 'white',
                marginBottom: '20px'
              }}>
                <div style={{ fontSize: '13px', opacity: 0.9, marginBottom: '8px' }}>许可证</div>
                <div style={{ fontSize: '20px', fontFamily: 'monospace', fontWeight: 600, letterSpacing: '2px' }}>
                  {licenseDetail.license_key}
                </div>
                <div style={{
                  display: 'inline-block',
                  marginTop: '12px',
                  padding: '6px 16px',
                  background: 'rgba(255,255,255,0.2)',
                  borderRadius: '20px',
                  fontSize: '14px'
                }}>
                  {licenseDetail.license_type === 'year' ? '年度授权' :
                   licenseDetail.license_type === 'permanent' ? '永久授权' :
                   licenseDetail.license_type === 'custom' ? '自定义授权' :
                   licenseDetail.license_type === 'trial' ? '试用授权' : licenseDetail.license_type}
                </div>
              </div>

              {/* 状态卡片 */}
              <div style={{
                background: 'white',
                borderRadius: '12px',
                padding: '20px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-around'
              }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: licenseDetail.bound ? '#38a169' : '#3182ce' }}>
                    {licenseDetail.revoked ? '已撤销' : licenseDetail.bound ? '已激活' : '未激活'}
                  </div>
                  <div style={{ fontSize: '13px', color: '#888', marginTop: '4px' }}>激活状态</div>
                </div>
                <div style={{ width: '1px', background: '#eee' }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: licenseDetail.expires_at ? (new Date(licenseDetail.expires_at) < new Date() ? '#e53e3e' : '#38a169') : '#667eea' }}>
                    {licenseDetail.expires_at ? (new Date(licenseDetail.expires_at) < new Date() ? '已过期' : '有效') : '永久'}
                  </div>
                  <div style={{ fontSize: '13px', color: '#888', marginTop: '4px' }}>使用状态</div>
                </div>
              </div>

              {/* 信息列表 */}
              <div style={{
                background: 'white',
                borderRadius: '12px',
                padding: '20px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
              }}>
                <DetailRow label="绑定机器" value={licenseDetail.machine_code || '-'} mono />
                <DetailRow label="激活时间" value={licenseDetail.activated_at || '-'} />
                <DetailRow label="到期时间" value={licenseDetail.expires_at || '-'} />
                <DetailRow label="绑定状态" value={licenseDetail.bound ? '已绑定' : '已解绑'} />
                <DetailRow label="创建时间" value={licenseDetail.created_at || '-'} />
              </div>

              {/* 授权码 */}
              {licenseDetail.auth_code && (
                <div style={{
                  marginTop: '16px',
                  background: 'white',
                  borderRadius: '12px',
                  padding: '20px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
                }}>
                  <div style={{ fontSize: '14px', color: '#666', marginBottom: '12px', fontWeight: 500 }}>授权码（JWT格式）</div>
                  <div style={{
                    padding: '16px',
                    background: '#f8f9fa',
                    borderRadius: '8px',
                    fontFamily: 'monospace',
                    fontSize: '12px',
                    wordBreak: 'break-all',
                    lineHeight: '1.6',
                    color: '#333'
                  }}>
                    {licenseDetail.auth_code}
                  </div>
                </div>
              )}

              {/* 关闭按钮 */}
              <button
                onClick={() => setShowLicenseDetailModal(false)}
                style={{
                  width: '100%',
                  marginTop: '20px',
                  padding: '14px',
                  background: '#f5f5f5',
                  border: 'none',
                  borderRadius: '10px',
                  fontSize: '15px',
                  cursor: 'pointer',
                  color: '#666'
                }}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 自定义确认弹窗 */}
      {confirmModal.show && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            background: 'white',
            borderRadius: 12,
            padding: 24,
            minWidth: 360,
            maxWidth: 420,
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 18, fontWeight: 600, color: '#1a1a1a' }}>{confirmModal.title}</h3>
            <p style={{ margin: '0 0 24px 0', fontSize: 14, color: '#666', lineHeight: 1.6 }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                style={{
                  padding: '10px 20px',
                  borderRadius: 6,
                  border: '1px solid #e0e0e0',
                  background: '#fff',
                  fontSize: 14,
                  cursor: 'pointer',
                  color: '#666'
                }}
              >
                {confirmModal.cancelText || '取消'}
              </button>
              <button
                onClick={confirmModal.onConfirm}
                style={{
                  padding: '10px 20px',
                  borderRadius: 6,
                  border: 'none',
                  background: confirmModal.danger ? '#ef4444' : '#667eea',
                  fontSize: 14,
                  cursor: 'pointer',
                  color: '#fff',
                  fontWeight: 500
                }}
              >
                {confirmModal.confirmText || '确定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    height: '100vh'
  },
  sidebar: {
    width: '280px',
    height: '100vh',
    flexShrink: 0,
    background: 'linear-gradient(180deg, #667eea 0%, #764ba2 100%)',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column'
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '40px',
    padding: '10px'
  },
  projectSelector: {
    marginBottom: '20px',
    padding: '12px',
    background: 'rgba(255,255,255,0.1)',
    borderRadius: '10px'
  },
  projectSelectorLabel: {
    display: 'block',
    fontSize: '13px',
    color: 'rgba(255,255,255,0.7)',
    marginBottom: '10px',
    textTransform: 'uppercase'
  },
  projectSelect: {
    width: '100%',
    padding: '12px 14px',
    border: 'none',
    borderRadius: '6px',
    fontSize: '16px',
    background: 'white',
    cursor: 'pointer'
  },
  nav: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  navSection: {
    marginBottom: '8px'
  },
  navSectionTitle: {
    display: 'block',
    fontSize: '11px',
    color: 'rgba(255,255,255,0.5)',
    padding: '8px 16px',
    textTransform: 'uppercase'
  },
  menuSection: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    marginTop: '20px'
  },
  menuGroup: {
    display: 'flex',
    flexDirection: 'column'
  },
  menuButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px 18px',
    border: 'none',
    borderLeft: '3px solid transparent',
    borderRadius: '0',
    fontSize: '16px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
    textAlign: 'left',
    width: '100%',
    background: 'transparent',
    color: 'rgba(255,255,255,0.9)'
  },
  subMenu: {
    display: 'flex',
    flexDirection: 'column',
    paddingLeft: '24px',
    gap: '4px'
  },
  subMenuItem: {
    padding: '14px 20px',
    border: 'none',
    borderRadius: '6px',
    fontSize: '16px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
    textAlign: 'left',
    width: '100%'
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '14px 16px',
    borderRadius: '10px',
    border: 'none',
    fontSize: '15px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
    textAlign: 'left',
    width: '100%',
    background: 'transparent',
    color: 'white'
  },
  bottom: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    borderTop: '1px solid rgba(255,255,255,0.2)',
    paddingTop: '20px'
  },
  main: {
    flex: 1,
    minHeight: 0,
    height: '100vh',
    padding: '40px',
    overflowY: 'auto'
  },
  content: {
    width: '100%'
  },
  pageTitle: {
    fontSize: '28px',
    fontWeight: 600,
    marginBottom: '30px',
    color: '#333'
  },
  card: {
    background: 'white',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    marginBottom: '24px'
  },
  cardHeader: {
    padding: '28px 32px',
    borderBottom: '1px solid #f0f0f0'
  },
  cardTitle: {
    fontSize: '20px',
    fontWeight: 600,
    color: '#333'
  },
  cardContent: {
    padding: '32px'
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginBottom: '24px'
  },
  label: {
    fontSize: '18px',
    color: '#666',
    fontWeight: 500
  },
  select: {
    padding: '16px 20px',
    border: '1px solid #ddd',
    borderRadius: '8px',
    fontSize: '18px',
    backgroundColor: '#fafafa',
    cursor: 'pointer'
  },
  input: {
    padding: '16px 20px',
    border: '1px solid #ddd',
    borderRadius: '8px',
    fontSize: '18px',
    backgroundColor: '#fafafa'
  },
  filterInput: {
    padding: '10px 14px',
    border: '1px solid #e5e5e5',
    borderRadius: '6px',
    fontSize: '14px',
    backgroundColor: '#fff',
    width: '100%',
    boxSizing: 'border-box',
    outline: 'none',
    transition: 'border-color 0.2s'
  },
  typeSelector: {
    display: 'flex',
    gap: '16px',
    marginBottom: '28px'
  },
  typeButton: {
    flex: 1,
    padding: '18px',
    borderRadius: '10px',
    border: 'none',
    fontSize: '17px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s'
  },
  generateButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    width: '100%',
    padding: '18px',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    border: 'none',
    borderRadius: '10px',
    fontSize: '18px',
    fontWeight: 600,
    cursor: 'pointer'
  },
  error: {
    padding: '14px 18px',
    background: '#fff5f5',
    color: '#e53e3e',
    borderRadius: '8px',
    fontSize: '16px',
    marginTop: '18px'
  },
  resultBox: {
    marginTop: '28px',
    padding: '24px',
    background: '#f8f9ff',
    borderRadius: '10px',
    border: '1px solid #e8ecff'
  },
  resultLabel: {
    fontSize: '16px',
    color: '#666',
    marginBottom: '14px'
  },
  resultKey: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '20px',
    background: 'white',
    padding: '18px 24px',
    borderRadius: '8px',
    border: '1px solid #ddd'
  },
  copyButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    background: '#667eea',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    fontSize: '15px',
    cursor: 'pointer'
  },
  resultHint: {
    marginTop: '14px',
    fontSize: '15px',
    color: '#888'
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '20px',
    marginBottom: '24px'
  },
  statCard: {
    background: 'white',
    borderRadius: '12px',
    padding: '24px',
    textAlign: 'center',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
  },
  statValue: {
    fontSize: '32px',
    fontWeight: 700,
    color: '#667eea'
  },
  statLabel: {
    fontSize: '14px',
    color: '#888',
    marginTop: '8px'
  },
  tableContainer: {
    width: '100%',
    overflowX: 'auto'
  },
  table: {
    width: '100%',
    minWidth: '720px',
    tableLayout: 'fixed',
    borderCollapse: 'collapse'
  },
  tableLongText: {
    display: 'block',
    maxWidth: '100%',
    overflowX: 'auto',
    whiteSpace: 'nowrap',
    userSelect: 'text',
    fontFamily: 'monospace'
  },
  th: {
    textAlign: 'left',
    padding: '14px 12px',
    fontSize: '15px',
    color: '#666',
    fontWeight: 600,
    borderBottom: '2px solid #f0f0f0'
  },
  tr: {
    borderBottom: '1px solid #f5f5f5'
  },
  td: {
    padding: '14px 12px',
    fontSize: '15px',
    color: '#333'
  },
  loading: {
    textAlign: 'center',
    padding: '60px',
    color: '#888'
  },
  empty: {
    textAlign: 'center',
    padding: '60px',
    color: '#888',
    fontSize: '14px'
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000
  },
  modal: {
    background: 'white',
    borderRadius: '16px',
    width: '480px',
    overflow: 'hidden'
  },
  modalTitle: {
    padding: '24px 28px',
    fontSize: '20px',
    fontWeight: 600,
    borderBottom: '1px solid #f0f0f0'
  },
  modalContent: {
    padding: '28px',
    display: 'flex',
    flexDirection: 'column',
    gap: '20px'
  },
  modalInput: {
    padding: '14px 18px',
    border: '1px solid #ddd',
    borderRadius: '8px',
    fontSize: '15px'
  },
  modalFooter: {
    padding: '16px 24px',
    borderTop: '1px solid #f0f0f0',
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px'
  },
  cancelButton: {
    padding: '10px 20px',
    background: '#f5f5f5',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    cursor: 'pointer'
  },
  confirmButton: {
    padding: '10px 20px',
    background: '#667eea',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    cursor: 'pointer'
  },
  // Projects page styles
  contentHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '30px'
  },
  addButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    background: '#667eea',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    cursor: 'pointer'
  },
  code: {
    padding: '4px 8px',
    background: '#f5f5f5',
    borderRadius: '4px',
    fontSize: '14px',
    fontFamily: 'monospace'
  },
  badge: {
    padding: '4px 10px',
    borderRadius: '12px',
    fontSize: '12px',
    fontWeight: 500
  },
  actions: {
    display: 'flex',
    gap: '8px'
  },
  actionButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    background: '#f5f5f5',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    color: '#666'
  },
  detailGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '20px'
  },
  detailItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  detailLabel: {
    fontSize: '13px',
    color: '#888'
  },
  detailValue: {
    fontSize: '15px',
    color: '#333'
  },
  closeDetailButton: {
    marginTop: '20px',
    padding: '10px 16px',
    background: '#f5f5f5',
    border: 'none',
    borderRadius: '8px',
    fontSize: '14px',
    cursor: 'pointer'
  },
  modalHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '20px 24px',
    borderBottom: '1px solid #f0f0f0'
  },
  closeButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    background: 'none',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    color: '#999'
  },
  formField: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  formLabel: {
    fontSize: '14px',
    color: '#666',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  checkbox: {
    width: '16px',
    height: '16px',
    cursor: 'pointer'
  },
  pagination: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 0',
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 12
  },
  paginationInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    color: '#666'
  },
  paginationControls: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0
  },
  paginationButton: {
    padding: '6px 14px',
    border: '1px solid #e0e0e0',
    borderRadius: 6,
    background: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    color: '#333',
    transition: 'all 0.2s'
  },
  paginationButtonDisabled: {
    opacity: 0.4,
    cursor: 'not-allowed',
    border: '1px solid #e0e0e0',
    borderRadius: 6,
    background: '#f5f5f5',
    padding: '6px 14px',
    fontSize: 13,
    color: '#999'
  },
  paginationSelect: {
    padding: '6px 10px',
    borderRadius: 6,
    border: '1px solid #e0e0e0',
    fontSize: 13,
    background: '#fff',
    cursor: 'pointer'
  },
  paginationText: {
    fontSize: 13,
    color: '#666',
    padding: '0 8px'
  }
}