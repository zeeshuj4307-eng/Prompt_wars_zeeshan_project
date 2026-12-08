import { useState, type FormEvent } from 'react'
import { ArrowRight, GraduationCap, Sparkles, Users } from 'lucide-react'
import { DEMO_STUDENT_ID, DEMO_TEACHER } from '../lib/seed'
import { useApp } from '../lib/store'
import type { Role, Student, Teacher } from '../types'
import { Avatar, Button, Logo, cx } from './ui'

let preferredRole: Role | null = null

export function setPreferredRole(role: Role | null) {
  preferredRole = role
}

const ROLES: Array<{ role: Role; label: string; hint: string; icon: typeof Users }> = [
  { role: 'teacher', label: 'Teacher', hint: 'Oversight & reminders', icon: Users },
  { role: 'student', label: 'Student', hint: 'Logs & proof of work', icon: GraduationCap },
]

export function LoginGate() {
  const { state, dispatch } = useApp()
  const [role, setRole] = useState<Role>(() => {
    const initial = preferredRole ?? 'student'
    preferredRole = null
    return initial
  })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('ALPHA-1')
  const [error, setError] = useState<string | null>(null)

  function createId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}`
  }

  function chooseRole(next: Role) {
    setRole(next)
    setError(null)
    if (next === 'teacher') setCode('')
    else setCode((current) => current || 'ALPHA-1')
  }

  function loginTeacher(teacher: Teacher) {
    dispatch({
      type: 'LOGIN',
      session: {
        role: 'teacher',
        userId: teacher.id,
        name: teacher.name,
        email: teacher.email,
        teamId: null,
      },
      teacher,
    })
  }

  function loginStudent(account: Student) {
    dispatch({
      type: 'LOGIN',
      session: {
        role: 'student',
        userId: account.id,
        name: account.name,
        email: account.email,
        teamId: account.teamId,
      },
      student: account,
    })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const cleanName = name.trim()
    const cleanEmail = email.trim()

    if (cleanName.length < 2) {
      setError('Enter your name to continue.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.')
      return
    }

    if (role === 'teacher') {
      const known = state.teachers.find((teacher) => teacher.email.toLowerCase() === cleanEmail.toLowerCase())
      const teacher: Teacher =
        known ?? {
          id: createId('tc'),
          name: cleanName,
          email: cleanEmail,
          title: 'Teacher',
          teamIds: state.teams.map((team) => team.id),
        }
      loginTeacher(teacher)
      return
    }

    const team = state.teams.find((candidate) => candidate.code.toUpperCase() === code.trim().toUpperCase())
    if (!team) {
      setError('No class matches that code. Try ALPHA-1, BETA-2 or GAMMA-3.')
      return
    }

    const existing = state.students.find(
      (candidate) => candidate.teamId === team.id && candidate.email.toLowerCase() === cleanEmail.toLowerCase(),
    )
    loginStudent(
      existing ?? {
        id: createId('st'),
        teamId: team.id,
        name: cleanName,
        email: cleanEmail,
      },
    )
  }

  function demoTeacher() {
    loginTeacher(DEMO_TEACHER)
  }

  function demoStudent() {
    const student = state.students.find((candidate) => candidate.id === DEMO_STUDENT_ID) ?? state.students[0]
    if (!student) return
    loginStudent(student)
  }

  function teamCodeOf(teamId: string): string {
    return state.teams.find((team) => team.id === teamId)?.code ?? ''
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(58%_46%_at_50%_0%,#eef2ff_0%,rgba(248,250,252,0)_72%)]" />

      <div className="relative w-full max-w-[440px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={40} />
          <h1 className="mt-3.5 text-[23px] font-semibold tracking-tight text-ink">CommitFlow</h1>
          <p className="mt-1.5 max-w-[330px] text-[13px] leading-5 text-muted">
            Daily logs, team deadlines and verified proof of work — in one calm place.
          </p>
        </div>

        <div className="card animate-fade-up p-5 shadow-sm shadow-slate-200/70 sm:p-6">
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((entry) => {
              const Icon = entry.icon
              const active = role === entry.role
              return (
                <button
                  key={entry.role}
                  type="button"
                  onClick={() => chooseRole(entry.role)}
                  aria-pressed={active}
                  className={cx(
                    'group flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition',
                    active
                      ? 'border-indigo-200 bg-indigo-50/70 ring-1 ring-indigo-100'
                      : 'border-line bg-white hover:border-slate-300 hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cx(
                      'flex h-7 w-7 items-center justify-center rounded-lg transition',
                      active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    <Icon size={14} />
                  </span>
                  <span className={cx('text-[13px] font-semibold', active ? 'text-indigo-700' : 'text-slate-700')}>
                    {entry.label} login
                  </span>
                  <span className="text-[11px] leading-4 text-muted">{entry.hint}</span>
                </button>
              )
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-slate-600">Name</span>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setError(null)
                  }}
                  placeholder={role === 'teacher' ? DEMO_TEACHER.name : 'Diego Alvarez'}
                  className="field"
                  autoComplete="name"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11.5px] font-medium text-slate-600">Email</span>
                <input
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    setError(null)
                  }}
                  placeholder={role === 'teacher' ? DEMO_TEACHER.email : 'you@school.edu'}
                  className="field"
                  type="email"
                  autoComplete="email"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11.5px] font-medium text-slate-600">
                {role === 'teacher' ? 'Class code (optional)' : 'Team / class code'}
              </span>
              <input
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase())
                  setError(null)
                }}
                placeholder={role === 'teacher' ? 'FACULTY' : 'ALPHA-1'}
                className="field font-medium tracking-wide"
                autoComplete="off"
                spellCheck={false}
              />
              {role === 'student' ? (
                <span className="mt-1 block text-[11px] text-faint">Demo teams: ALPHA-1 · BETA-2 · GAMMA-3</span>
              ) : null}
            </label>

            {error ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11.5px] font-medium text-rose-700">
                {error}
              </p>
            ) : null}

            <Button type="submit" variant="primary" className="h-10 w-full">
              Enter {role === 'teacher' ? 'teacher dashboard' : 'student workspace'}
              <ArrowRight size={14} />
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-faint">or jump straight in</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Button onClick={demoTeacher} className="w-full">
              <Sparkles size={13} />
              Demo teacher
            </Button>
            <Button onClick={demoStudent} className="w-full">
              <Sparkles size={13} />
              Demo student
            </Button>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-line bg-white/80 p-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">Sample accounts · one click</p>

          <div className="mt-2 space-y-1.5">
            {state.teachers.map((teacher) => (
              <button
                key={teacher.id}
                type="button"
                onClick={() => loginTeacher(teacher)}
                className="flex w-full items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <Avatar name={teacher.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-ink">{teacher.name}</span>
                  <span className="block truncate text-[10.5px] text-muted">
                    {teacher.title} · {teacher.teamIds.length} team{teacher.teamIds.length === 1 ? '' : 's'}
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-indigo-600">
                  Teacher
                </span>
              </button>
            ))}
          </div>

          <p className="mt-2.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">Students</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {state.students.map((student) => (
              <button
                key={student.id}
                type="button"
                onClick={() => loginStudent(student)}
                className="rounded-full border border-line bg-white px-2 py-1 text-[11px] text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700"
              >
                {student.name.split(' ')[0]}
                <span className="ml-1 text-[9.5px] text-faint">{teamCodeOf(student.teamId)}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] leading-4 text-faint">
          Demo data lives only in this browser. Model access stays on the server.
        </p>
      </div>
    </div>
  )
}
