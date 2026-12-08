import { AlertTriangle, CalendarClock, Camera, Mail, Send, Users } from 'lucide-react'
import { formatRelative, isoToShort } from '../lib/dates'
import {
  COORDINATION_META,
  TEAM_STATUS_META,
  behindStudents,
  buildAlerts,
  dueLabel,
  dueTone,
  latestReview,
  nextDeadline,
  tasksWithoutDeadline,
  teamNextDeadline,
  teamSnapshot,
} from '../lib/derive'
import { buildReminderEmail, openMailto } from '../lib/email'
import { useApp } from '../lib/store'
import type { Student } from '../types'
import { Avatar, Button, Pill, ProgressBar, cx } from './ui'
import { useToast } from './Toast'

const GRID =
  'lg:grid-cols-[minmax(140px,1.05fr)_minmax(0,2fr)_minmax(0,1.05fr)_minmax(0,1.05fr)]'

interface Recipient {
  id: string
  name: string
  email: string
  teamName: string
}

function CellLabel({ children }: { children: string }) {
  return (
    <p className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-faint lg:hidden">{children}</p>
  )
}

export function TeacherDashboard() {
  const { state, dispatch } = useApp()
  const toast = useToast()

  const teacher = state.teachers.find((candidate) => candidate.id === state.session?.userId) ?? null
  const visibleTeams = teacher ? state.teams.filter((team) => teacher.teamIds.includes(team.id)) : state.teams
  const teamIds = visibleTeams.map((team) => team.id)
  const snapshots = visibleTeams.map((team) => teamSnapshot(state, team.id))
  const alerts = buildAlerts(state, teamIds)
  const behind = behindStudents(state, teamIds)
  const totalStudents = state.students.filter((student) => teamIds.includes(student.teamId)).length
  const average = snapshots.length
    ? Math.round(snapshots.reduce((sum, snapshot) => sum + snapshot.average, 0) / snapshots.length)
    : 0
  const teacherName = state.session?.name ?? 'Your teacher'

  function teamNameOf(teamId: string): string {
    return state.teams.find((team) => team.id === teamId)?.name ?? 'Team'
  }

  function sendReminders(recipients: Recipient[], title: string) {
    if (recipients.length === 0) return
    const firstNames = recipients.map((recipient) => recipient.name.split(' ')[0])
    const { subject, body } = buildReminderEmail({
      recipient: firstNames.length === 1 ? firstNames[0] : firstNames.slice(0, 3).join(', '),
      teacherName,
      teamName: recipients[0].teamName,
    })
    dispatch({ type: 'SEND_REMINDER', studentIds: recipients.map((recipient) => recipient.id), title, body })
    openMailto(
      recipients.map((recipient) => recipient.email),
      subject,
      body,
    )
    toast.push({
      title:
        recipients.length === 1
          ? `Reminder sent to ${firstNames[0]}`
          : `Reminders sent to ${recipients.length} students`,
      description: 'In-app notification delivered · deadline & coordination email drafted.',
      tone: 'success',
    })
  }

  function remindStudent(student: Student) {
    sendReminders(
      [{ id: student.id, name: student.name, email: student.email, teamName: teamNameOf(student.teamId) }],
      'Deadline & coordination reminder',
    )
  }

  function remindTeam(teamId: string) {
    const recipients = state.students
      .filter((student) => student.teamId === teamId)
      .map((student) => ({
        id: student.id,
        name: student.name,
        email: student.email,
        teamName: teamNameOf(student.teamId),
      }))
    sendReminders(recipients, `${teamNameOf(teamId)} · deadline & coordination reminder`)
  }

  function notifyAllBehind() {
    sendReminders(
      behind.map((row) => ({
        id: row.student.id,
        name: row.student.name,
        email: row.student.email,
        teamName: teamNameOf(row.student.teamId),
      })),
      'Deadline & coordination reminder',
    )
  }

  function setDeadline(taskId: string, title: string, value: string) {
    if (!value) return
    dispatch({ type: 'SET_DUE', taskId, dueDate: value })
    toast.push({ title: 'Deadline added', description: `${title} is now due ${isoToShort(value)}.`, tone: 'success' })
  }

  const stats = [
    { label: 'Students', value: String(totalStudents), note: `${visibleTeams.length} teams` },
    { label: 'Average progress', value: `${average}%`, note: 'across all teams' },
    { label: 'Behind schedule', value: String(behind.length), note: behind.length > 0 ? 'need a nudge' : 'all clear' },
    {
      label: 'Verified photos',
      value: String(state.photos.length),
      note: state.duplicates.length > 0 ? `${state.duplicates.length} duplicates blocked` : 'hash stamped',
    },
  ]

  return (
    <div className="animate-fade-up space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-ink">Class overview</h1>
          <p className="mt-1 text-[13px] text-muted">
            {teacher
              ? `${teacher.title} · ${visibleTeams.length} of ${state.teams.length} teams under your review`
              : 'Each team reads top to bottom: team info, work, submissions, then status and deadlines.'}
          </p>
        </div>
        <Button variant="primary" onClick={notifyAllBehind} disabled={behind.length === 0}>
          <Send size={14} />
          Notify all behind students
          {behind.length > 0 ? ` (${behind.length})` : ''}
        </Button>
      </header>

      {alerts.length > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle size={15} className="text-amber-600" />
            <h2 className="text-[13px] font-semibold text-amber-900">Needs your attention</h2>
            <Pill tone="amber">{alerts.length} signals</Pill>
            <span className="ml-auto text-[11.5px] text-amber-800/70">
              Coordination, stale logs, missing dates and deadlines within 3 days
            </span>
          </div>
          <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
            {alerts.slice(0, 4).map((alert) => (
              <li key={alert.id} className="flex items-start gap-2 text-[12px] leading-[18px] text-amber-950/80">
                <span
                  className={cx(
                    'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                    alert.tone === 'rose' ? 'bg-rose-500' : 'bg-amber-500',
                  )}
                />
                {alert.text}
              </li>
            ))}
          </ul>
          {alerts.length > 4 ? (
            <p className="mt-2 text-[11.5px] font-medium text-amber-800/80">+{alerts.length - 4} more teams below</p>
          ) : null}
        </section>
      ) : (
        <section className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-[12.5px] text-emerald-800">
          <AlertTriangle size={14} className="text-emerald-600" />
          Nothing is slipping right now — every team logged recently and every task has a deadline.
        </section>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">{stat.label}</p>
            <p className="mt-1.5 text-[22px] font-semibold leading-none tracking-tight text-ink">{stat.value}</p>
            <p className="mt-1.5 text-[11.5px] text-muted">{stat.note}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[13.5px] font-semibold text-ink">Teams</h2>
          <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <Users size={12} />
            {totalStudents} students ·{' '}
            {state.tasks.filter((task) => task.done && teamIds.includes(task.teamId)).length}/
            {state.tasks.filter((task) => teamIds.includes(task.teamId)).length} tasks done
          </p>
        </div>

        {snapshots.map((snapshot) => {
          const team = state.teams.find((candidate) => candidate.id === snapshot.teamId)
          if (!team) return null
          const status = TEAM_STATUS_META[snapshot.status]
          const photos = state.photos.filter((photo) => photo.teamId === team.id)
          const openTasks = state.tasks.filter((task) => task.teamId === team.id && !task.done)
          const undated = tasksWithoutDeadline(state, team.id)
          const unassigned = openTasks.filter((task) => !task.ownerId)
          const teamNext = teamNextDeadline(state, team.id)
          const review = latestReview(state, team.id)
          const reviewer = review?.byId ? state.students.find((person) => person.id === review.byId) : null

          return (
            <article key={team.id} className="card overflow-hidden">
              <div className="border-b border-line bg-slate-50/60 px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-semibold text-ink">{team.name}</h3>
                  <Pill tone="slate">{team.code}</Pill>
                  <Pill tone={status.tone} dot>
                    {status.label}
                  </Pill>
                  <div className="ml-auto flex items-center gap-2">
                    <span className="hidden text-[11px] text-muted sm:inline">avg {snapshot.average}%</span>
                    <div className="hidden w-24 sm:block">
                      <ProgressBar value={snapshot.average} />
                    </div>
                    <Button size="sm" onClick={() => remindTeam(team.id)}>
                      <Mail size={13} />
                      Send reminder
                    </Button>
                  </div>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                  <span>{snapshot.rows.length} students</span>
                  <span className="text-slate-300">·</span>
                  <span>{openTasks.length} open tasks</span>
                  <span className="text-slate-300">·</span>
                  <span>{photos.length} verified photos</span>
                  {undated.length > 0 ? (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-amber-700">{undated.length} without a deadline</span>
                    </>
                  ) : null}
                </p>
              </div>

              <div
                className={cx(
                  'hidden gap-3 border-b border-line px-4 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-faint lg:grid',
                  GRID,
                )}
              >
                <span>Student</span>
                <span>Work assigned</span>
                <span>Submission</span>
                <span>Status &amp; deadline</span>
              </div>

              <ul className="divide-y divide-line">
                {snapshot.rows.map((row) => {
                  const coordination = COORDINATION_META[row.coordination]
                  const next = nextDeadline(state, row.student.id)
                  const taskCount = row.total
                  return (
                    <li key={row.student.id} className={cx('grid gap-2 px-4 py-3 lg:items-start', GRID)}>
                      <div className="flex items-start gap-2.5">
                        <Avatar name={row.student.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-medium text-ink">{row.student.name}</p>
                          <p className="truncate text-[10.5px] text-muted">{row.student.email}</p>
                          <button
                            type="button"
                            onClick={() => remindStudent(row.student)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition hover:text-indigo-600"
                          >
                            <Mail size={11} />
                            Remind
                          </button>
                        </div>
                      </div>

                      <div>
                        <CellLabel>Work assigned</CellLabel>
                        {taskCount === 0 ? (
                          <p className="text-[11.5px] text-muted">No work assigned yet</p>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {row.tasks.map((task) => (
                              <span
                                key={task.id}
                                title={task.title}
                                className={cx(
                                  'max-w-full truncate rounded border px-1.5 py-0.5 text-[10.5px]',
                                  task.done
                                    ? 'border-emerald-100 bg-emerald-50 text-emerald-700'
                                    : 'border-slate-200 bg-slate-50 text-slate-600',
                                )}
                              >
                                {task.done ? '✓ ' : ''}
                                {task.title.length > 30 ? `${task.title.slice(0, 28)}…` : task.title}
                              </span>
                            ))}
                          </div>
                        )}
                        {row.tasks
                          .filter((task) => !task.done && !task.dueDate)
                          .map((task) => (
                            <div key={task.id} className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-medium text-amber-700">No deadline</span>
                              <input
                                type="date"
                                aria-label={`Set a deadline for ${task.title}`}
                                onChange={(event) => setDeadline(task.id, task.title, event.target.value)}
                                className="h-6 rounded border border-amber-200 bg-white px-1 text-[10.5px] text-slate-600"
                              />
                            </div>
                          ))}
                      </div>

                      <div className="text-[11px] leading-[17px] text-muted">
                        <CellLabel>Submission</CellLabel>
                        <p>Log · {row.lastLogAt ? formatRelative(row.lastLogAt) : 'never'}</p>
                        <p>Photo · {row.lastPhotoAt ? formatRelative(row.lastPhotoAt) : 'none yet'}</p>
                      </div>

                      <div>
                        <CellLabel>Status &amp; deadline</CellLabel>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Pill tone={coordination.tone} dot>
                            {coordination.label}
                          </Pill>
                          <span className="text-[11px] font-semibold text-slate-700">{row.percent}%</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {next?.dueDate ? (
                            <Pill tone={dueTone(next.dueDate, false)}>{dueLabel(next.dueDate)}</Pill>
                          ) : row.total > 0 && row.done === row.total ? (
                            <Pill tone="emerald">All done</Pill>
                          ) : (
                            <Pill tone="amber">No deadline</Pill>
                          )}
                          <span className="truncate text-[10.5px] text-muted">
                            {next ? next.title : `${row.done}/${row.total} done`}
                          </span>
                        </div>
                      </div>
                    </li>
                  )
                })}

                {unassigned.length > 0 ? (
                  <li className={cx('grid gap-2 bg-amber-50/40 px-4 py-3 lg:items-start', GRID)}>
                    <div>
                      <p className="text-[12px] font-medium text-amber-900">Unassigned work</p>
                      <p className="text-[10.5px] text-amber-800/70">{unassigned.length} task(s) need an owner</p>
                    </div>
                    <div>
                      <CellLabel>Work assigned</CellLabel>
                      <div className="flex flex-wrap gap-1">
                        {unassigned.map((task) => (
                          <span
                            key={task.id}
                            className="max-w-full truncate rounded border border-amber-200 bg-white px-1.5 py-0.5 text-[10.5px] text-amber-800"
                          >
                            {task.title.length > 30 ? `${task.title.slice(0, 28)}…` : task.title}
                          </span>
                        ))}
                      </div>
                      {unassigned
                        .filter((task) => !task.dueDate)
                        .map((task) => (
                          <div key={task.id} className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-medium text-amber-700">No deadline</span>
                            <input
                              type="date"
                              aria-label={`Set a deadline for ${task.title}`}
                              onChange={(event) => setDeadline(task.id, task.title, event.target.value)}
                              className="h-6 rounded border border-amber-200 bg-white px-1 text-[10.5px] text-slate-600"
                            />
                          </div>
                        ))}
                    </div>
                    <div className="text-[11px] text-muted">
                      <CellLabel>Submission</CellLabel>
                      —
                    </div>
                    <div>
                      <CellLabel>Status &amp; deadline</CellLabel>
                      <Pill tone="amber">Needs an owner</Pill>
                    </div>
                  </li>
                ) : null}
              </ul>

              <div className="border-t border-line bg-slate-50/60 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Pill tone={status.tone} dot>
                    Team status · {status.label}
                  </Pill>
                  <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
                    <CalendarClock size={11} />
                    {teamNext?.dueDate
                      ? `Next team deadline ${isoToShort(teamNext.dueDate)} · ${teamNext.title}`
                      : 'No deadline set for this team'}
                  </span>
                  <span className="ml-auto flex items-center gap-1.5 text-[11px] text-faint">
                    <Camera size={11} />
                    {photos.length} verified
                  </span>
                </div>
                {review ? (
                  <div className="mt-2 rounded-lg border border-line bg-white px-2.5 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="indigo">{review.ai ? 'AI team review' : 'Team review'}</Pill>
                      <span className="text-[10.5px] text-faint">
                        {reviewer ? reviewer.name.split(' ')[0] : 'Student'} · {formatRelative(review.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-4 text-slate-600">{review.summary}</p>
                  </div>
                ) : null}
              </div>
            </article>
          )
        })}
      </section>

      <p className="flex items-center gap-1.5 pt-1 text-[11px] text-faint">
        <Camera size={12} />
        Proof-of-work photos are verified by content hash across all teams; duplicates are rejected automatically.
      </p>
    </div>
  )
}
