import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { Chat } from './pages/Chat'
import { Dashboard } from './pages/Dashboard'
import { Delivery } from './pages/Delivery'
import { Documents } from './pages/Documents'
import { PolicyLab } from './pages/PolicyLab'
import { Settings } from './pages/Settings'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="nyaraka" element={<Documents />} />
        <Route path="uliza" element={<Chat />} />
        <Route path="utekelezaji" element={<Delivery />} />
        <Route path="sera" element={<PolicyLab />} />
        <Route path="mipangilio" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
