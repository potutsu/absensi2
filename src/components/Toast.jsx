export default function Toast({ type, msg }) {
  if (!msg) return null
  const icons = { error: '⚠️', success: '✅', info: 'ℹ️' }
  return (
    <div className={`toast toast-${type}`}>
      <span>{icons[type]}</span>
      <span>{msg}</span>
    </div>
  )
}
