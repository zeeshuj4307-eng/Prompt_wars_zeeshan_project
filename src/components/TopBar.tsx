import { useEffect, useState } from 'react'
import { ArrowLeftRight, Bell, BellRing, LogOut, X } from 'lucide-react'
import { formatRelative } from '../lib/dates'
import { useApp } from '../lib/store'
import { Avatar, Button, Logo, Pill, cx } from './ui'
import { setPreferredRole } from './LoginGate'

const KIND_TONE: Record<string, string> = {
  reminder: 'bg-amber-50 text-amber-600',
  deadline: 'bg-rose-50 text-rose-600',
  submission: 'bg-emerald-50 text-emerald-600',
  system: 'bg-indigo-50 text-indigo-600',
}

export function TopBar() {
  const { state, dispatch } = useApp()
  const [open, setOpen] = useState(false)
  const session = state.session
  if (!session) return null

  const role = session.role
  const teacherTeams = state.teachers.find((teacher) => teacher.id === session.userId)?.teamIds
  const notes = state.notifications
    .filter((note) => {
      if (note.audience !== role) return false
      if (role === 'teacher') return !note.teamId || !teacherTeams || teacherTeams.includes(note.teamId)
      return note.studentId === session.userId
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unread = notes.filter((note) => !note.read)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function switchRole() {
    setPreferredRole(role === 'teacher' ? 'student' : 'teacher')
    dispatch({ type: 'LOGOUT' })
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[1180px] items-center gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <Logo size={26} />
          <span className="text-[14px] font-semibold tracking-tight text-ink">CommitFlow</span>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <div className="relative">
            <button
              type="button"
              aria-label={unread.length > 0 ? `Notifications, ${unread.length} unread` : 'Notifications'}
              onClick={() => setOpen((value) => !value)}
              className={cx(
                'relative flex h-9 w-9 items-center justify-center rounded-lg border transition',
                open
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:border-line hover:bg-slate-50 hover:text-slate-800',
              )}
            >
              {unread.length > 0 ? <BellRing size={16} /> : <Bell size={16} />}
              {unread.length > 0 ? (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-rose-500 ring-2 ring-white" />
              ) : null}
            </button>

            {open ? (
              <>
                <button
                  type="button"
                  aria-label="Close notifications"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setOpen(false)}
                />
                <div className="animate-fade-up absolute right-0 z-50 mt-2 w-[330px] overflow-hidden rounded-xl border border-line bg-white shadow-xl shadow-slate-900/10">
                  <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <p className="text-[12.5px] font-semibold text-ink">Notifications</p>
                      {unread.length > 0 ? <Pill tone="rose">{unread.length} new</Pill> : null}
                    </div>
                    <div className="flex items-center gap-1">
                      {unread.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => dispatch({ type: 'MARK_ALL_READ', role, studentId: session.userId })}
                          className="rounded px-1.5 py-1 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50"
                        >
                          Mark all read
                        </button>
                      ) : null}
                      <button
                        type="button"
                        aria-label="Close"
                        onClick={() => setOpen(false)}
                        className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="max-h-[320px] overflow-y-auto">
                    {notes.length === 0 ? (
                      <p className="px-3.5 py-8 text-center text-[12px] text-muted">
                        You're all caught up.
                        <br />
                        Reminders land here.
                      </p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {notes.slice(0, 12).map((note) => {
                          const student = note.studentId
                            ? state.students.find((candidate) => candidate.id === note.studentId)
                            : null
                          return (
                            <li key={note.id}>
                              <button
                                type="button"
                                onClick={() => dispatch({ type: 'MARK_READ', id: note.id })}
                                className={cx(
                                  'flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50',
                                  note.read ? 'opacity-65' : '',
                                )}
                              >
                                <span
                                  className={cx(
                                    'mt-1 flex h-1.5 w-1.5 shrink-0 rounded-full',
                                    note.read ? 'bg-slate-300' : 'bg-rose-500',
                                  )}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-baseline justify-between gap-2">
                                    <span className="truncate text-[12.5px] font-medium text-ink">{note.title}</span>
                                    <span className="shrink-0 text-[10.5px] text-faint">
                                      {formatRelative(note.createdAt)}
                                    </span>
                                  </span>
                                  <span className="mt-0.5 block text-[11.5px] leading-4 text-muted">{note.body}</span>
                                  {student ? (
                                    <span className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500">
                                      <span
                                        className={cx(
                                          'flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-semibold',
                                          KIND_TONE[note.kind] ?? KIND_TONE.system,
                                        )}
                                      >
                                        {student.name.slice(0, 1)}
                                      </span>
                                      {student.name}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          <span className="mx-1 hidden h-5 w-px bg-line sm:block" />

          <div className="flex items-center gap-2">
            <Avatar name={session.name} size="sm" />
            <div className="hidden leading-tight sm:block">
              <p className="max-w-[150px] truncate text-[12.5px] font-medium text-ink">{session.name}</p>
              <div className="mt-0.5">
                <Pill tone="indigo">{role === 'teacher' ? 'Teacher' : 'Student'}</Pill>
              </div>
            </div>
          </div>

          <Button size="sm" variant="ghost" onClick={switchRole} title="Switch role">
            <ArrowLeftRight size={13} />
            <span className="hidden sm:inline">Switch role</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => dispatch({ type: 'LOGOUT' })}
            title="Log out"
            aria-label="Log out"
            className="px-2"
          >
            <LogOut size={14} />
          </Button>
        </div>
      </div>
    </header>
  )
}
