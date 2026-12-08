import { LoginGate } from './components/LoginGate'
import { StudentWorkspace } from './components/StudentWorkspace'
import { TeacherDashboard } from './components/TeacherDashboard'
import { ToastProvider } from './components/Toast'
import { TopBar } from './components/TopBar'
import { AppProvider, useApp } from './lib/store'

function Shell() {
  const { state } = useApp()

  if (!state.session) return <LoginGate />

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-6 sm:px-6">
        {state.session.role === 'teacher' ? <TeacherDashboard /> : <StudentWorkspace />}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </ToastProvider>
  )
}
