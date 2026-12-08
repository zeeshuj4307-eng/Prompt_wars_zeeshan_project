import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  ClipboardList,
  Hash,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react'
import { daysUntil, formatRelative, isToday, isoToShort } from '../lib/dates'
import {
  COORDINATION_META,
  TEAM_STATUS_META,
  dueLabel,
  dueTone,
  latestReview,
  loggedToday,
  nextDeadline,
  photoToday,
  studentMetrics,
  tasksWithoutDeadline,
  teamNextDeadline,
  teamSnapshot,
} from '../lib/derive'
import { extractCommitments, type ExtractionResult } from '../lib/extract'
import { analyzeImageFile, findDuplicate, nextVerificationId } from '../lib/photo'
import { buildReviewInput, localReview } from '../lib/review'
import { getHealth, reviewTeam, verifyPhoto } from '../lib/api'
import { useApp } from '../lib/store'
import type { Student, Task } from '../types'
import { Avatar, Button, Pill, ProgressBar, cx } from './ui'
import { useToast } from './Toast'

function uid(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

function Section({
  step,
  title,
  hint,
  action,
  children,
}: {
  step: number
  title: string
  hint?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-center gap-2.5 border-b border-line bg-slate-50/50 px-4 py-2.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-slate-500 ring-1 ring-line">
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
          {hint ? <p className="truncate text-[11px] text-muted">{hint}</p> : null}
        </div>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

export function StudentWorkspace() {
  const { student } = useApp()
  if (!student) return null
  return <Workspace student={student} />
}

function Workspace({ student }: { student: Student }) {
  const { state, dispatch } = useApp()
  const toast = useToast()

  const metrics = studentMetrics(state, student)
  const team = state.teams.find((candidate) => candidate.id === student.teamId)
  const teamName = team?.name ?? 'Your team'
  const teamTasks = state.tasks.filter((task) => task.teamId === student.teamId)
  const snapshot = team ? teamSnapshot(state, team.id) : null
  const statusMeta = snapshot ? TEAM_STATUS_META[snapshot.status] : TEAM_STATUS_META.on

  const notes = state.notifications
    .filter((note) => note.audience === 'student' && note.studentId === student.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unread = notes.filter((note) => !note.read)
  const logDone = loggedToday(state, student.id)
  const photoDone = photoToday(state, student.id)
  const showBanner = unread.length > 0 || !logDone || !photoDone

  const members = snapshot?.rows ?? []
  const mine = [...metrics.tasks].sort(
    (a, b) => Number(a.done) - Number(b.done) || (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31'),
  )
  const claimable = teamTasks.filter((task) => !task.ownerId && !task.done)
  const undatedTeam = tasksWithoutDeadline(state, student.teamId)
  const feed = [...state.photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const myPhotos = feed.filter((photo) => photo.studentId === student.id)
  const todayLog = state.logs.find((log) => log.studentId === student.id && isToday(log.createdAt)) ?? null
  const openTasks = teamTasks.filter((task) => !task.done)
  const overdue = openTasks.filter((task) => task.dueDate && (daysUntil(task.dueDate) ?? 0) < 0).length
  const teamNext = team ? teamNextDeadline(state, team.id) : null
  const review = latestReview(state, student.teamId)
  const reviewer = review?.byId ? state.students.find((person) => person.id === review.byId) : null
  const reviewInput = buildReviewInput(state, student.teamId)
  const previewReview = reviewInput ? localReview(reviewInput) : null

  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState('')
  const [extracted, setExtracted] = useState<ExtractionResult | null>(null)
  const [fromChat, setFromChat] = useState(false)
  const [added, setAdded] = useState(false)
  const logRef = useRef<HTMLTextAreaElement>(null)

  const [busy, setBusy] = useState<'idle' | 'reading' | 'verifying'>('idle')
  const [dragging, setDragging] = useState(false)
  const [photoError, setPhotoError] = useState<{ message: string; detail?: string } | null>(null)
  const [aiOn, setAiOn] = useState<boolean | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    getHealth()
      .then((health) => {
        if (alive) setAiOn(health.ai)
      })
      .catch(() => {
        if (alive) setAiOn(false)
      })
    return () => {
      alive = false
    }
  }, [])

  function nameOf(ownerId: string | null): string | null {
    if (!ownerId) return null
    const owner = state.students.find((candidate) => candidate.id === ownerId)
    return owner ? owner.name.split(' ')[0] : null
  }

  function dismissBanner() {
    dispatch({ type: 'MARK_ALL_READ', role: 'student', studentId: student.id })
    setExpanded(false)
  }

  function focusLog() {
    logRef.current?.focus()
    logRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  function requestDeadline(task: Task) {
    dispatch({
      type: 'NOTIFY',
      notification: {
        audience: 'teacher',
        teamId: student.teamId,
        kind: 'deadline',
        title: `${student.name} needs a deadline`,
        body: `"${task.title}" has no due date yet in ${teamName}. Please add one.`,
      },
    })
    toast.push({
      title: 'Deadline request sent',
      description: `Your teacher was notified about "${task.title}".`,
      tone: 'success',
    })
  }

  function requestTeamDeadlines() {
    if (undatedTeam.length === 0) return
    dispatch({
      type: 'NOTIFY',
      notification: {
        audience: 'teacher',
        teamId: student.teamId,
        kind: 'deadline',
        title: `${student.name} asked for ${undatedTeam.length} deadline${undatedTeam.length === 1 ? '' : 's'}`,
        body: `${teamName}: ${undatedTeam
          .map((task) => task.title)
          .slice(0, 3)
          .join(', ')} ${undatedTeam.length === 1 ? 'has' : 'have'} no due date.`,
      },
    })
    toast.push({
      title: 'Request sent to your teacher',
      description: `${undatedTeam.length} task${undatedTeam.length === 1 ? '' : 's'} flagged as missing a deadline.`,
      tone: 'success',
    })
  }

  function saveLog() {
    const text = draft.trim()
    if (!text) {
      toast.push({ title: 'Write a quick update first', description: 'One or two lines is plenty.', tone: 'error' })
      logRef.current?.focus()
      return
    }

    const isChat = /^[A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+)?\s*:\s*\S/m.test(text)
    dispatch({
      type: 'ADD_LOG',
      entry: {
        id: uid('log'),
        studentId: student.id,
        teamId: student.teamId,
        text,
        kind: isChat ? 'sync' : 'log',
        createdAt: new Date().toISOString(),
      },
    })
    dispatch({
      type: 'NOTIFY',
      notification: {
        audience: 'teacher',
        teamId: student.teamId,
        kind: 'submission',
        title: `New log from ${student.name}`,
        body: text.length > 110 ? `${text.slice(0, 108).trimEnd()}…` : text,
      },
    })

    const result = extractCommitments(text, state.students, student, teamTasks)
    setExtracted(result.tasks.length > 0 || result.clashes.length > 0 ? result : null)
    setFromChat(isChat)
    setAdded(false)
    setDraft('')
    toast.push({
      title: 'Log saved',
      description:
        result.tasks.length > 0
          ? `${result.tasks.length} commitment${result.tasks.length === 1 ? '' : 's'} extracted from your notes.`
          : 'Your teacher can see this update right away.',
      tone: 'success',
    })
  }

  function addExtractedTasks() {
    if (!extracted || extracted.tasks.length === 0) return
    const createdAt = new Date().toISOString()
    const created: Task[] = extracted.tasks.map((item) => ({
      id: uid('k'),
      teamId: student.teamId,
      ownerId: item.ownerId,
      title: item.title,
      dueDate: item.dueDate,
      done: false,
      createdAt,
      source: fromChat ? 'chat' : 'log',
    }))
    dispatch({ type: 'ADD_TASKS', tasks: created })
    setAdded(true)
    toast.push({
      title: `${created.length} task${created.length === 1 ? '' : 's'} added`,
      description: 'They are on the team board and in the teacher view now.',
      tone: 'success',
    })
  }

  async function runReview() {
    const payload = buildReviewInput(state, student.teamId)
    if (!payload) return
    setReviewing(true)
    try {
      const local = localReview(payload)
      const remote = await reviewTeam(payload)
      const summary = remote.ai ? remote.summary : local.summary
      dispatch({
        type: 'ADD_REVIEW',
        review: {
          id: uid('rev'),
          teamId: student.teamId,
          byId: student.id,
          summary,
          status: payload.status,
          ai: remote.ai,
          createdAt: new Date().toISOString(),
        },
      })
      dispatch({
        type: 'NOTIFY',
        notification: {
          audience: 'teacher',
          teamId: student.teamId,
          kind: 'submission',
          title: `${student.name} shared a team review`,
          body: summary.slice(0, 130),
        },
      })
      toast.push({
        title: remote.ai ? 'AI team review ready' : 'Team review ready',
        description: 'Shared with your teacher in the team status view.',
        tone: 'success',
      })
    } finally {
      setReviewing(false)
    }
  }

  async function handleFile(file: File) {
    setPhotoError(null)

    if (!file.type.startsWith('image/')) {
      setPhotoError({ message: 'That file is not an image.', detail: 'Upload a PNG, JPG or WebP screenshot of your work.' })
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError({ message: 'That image is too large.', detail: 'Keep it under 8 MB so verification stays quick.' })
      return
    }

    setBusy('reading')
    try {
      const analysis = await analyzeImageFile(file)
      const duplicate = findDuplicate(analysis, state.photos)

      if (duplicate) {
        const original = state.students.find((candidate) => candidate.id === duplicate.studentId)
        dispatch({
          type: 'ADD_DUPLICATE',
          attempt: {
            id: uid('dup'),
            studentId: student.id,
            originalPhotoId: duplicate.id,
            createdAt: new Date().toISOString(),
          },
        })
        dispatch({
          type: 'NOTIFY',
          notification: {
            audience: 'teacher',
            teamId: student.teamId,
            kind: 'system',
            title: 'Duplicate photo blocked',
            body: `${student.name} tried to submit an image already verified under ${duplicate.verificationId}.`,
          },
        })
        setPhotoError({
          message: `Duplicate Image Detected! Already submitted under ID #${duplicate.verificationId}. Please upload original work.`,
          detail: `First verified for ${original?.name ?? 'another student'} ${formatRelative(duplicate.createdAt)}. Content hash and visual fingerprint match.`,
        })
        toast.push({
          title: 'Duplicate image blocked',
          description: `Already verified as ${duplicate.verificationId}. Upload original work.`,
          tone: 'error',
        })
        return
      }

      setBusy('verifying')
      const fallback = `Submitted work photo (${analysis.width}×${analysis.height}px). Content hash verified — AI visual summary unavailable.`
      const verdict = await verifyPhoto(analysis.aiImage, fallback)
      const verificationId = nextVerificationId(
        analysis.hash,
        new Set(state.photos.map((photo) => photo.verificationId)),
      )

      dispatch({
        type: 'ADD_PHOTO',
        photo: {
          id: uid('photo'),
          studentId: student.id,
          teamId: student.teamId,
          summary: verdict.summary,
          verificationId,
          createdAt: new Date().toISOString(),
          thumb: analysis.thumb,
          hash: analysis.hash,
          phash: analysis.phash,
          aiVerified: verdict.ai,
        },
      })
      dispatch({
        type: 'NOTIFY',
        notification: {
          audience: 'teacher',
          teamId: student.teamId,
          kind: 'submission',
          title: `${student.name} verified a photo`,
          body: `${verdict.summary} · ${verificationId}`,
        },
      })

      if (!verdict.ai) setAiOn(false)
      toast.push({
        title: `Photo verified · ${verificationId}`,
        description: verdict.ai
          ? 'AI visual check passed and its content hash is now locked.'
          : 'Content hash locked. AI summary is not configured on this server.',
        tone: 'success',
      })
    } catch (cause) {
      setPhotoError({
        message: 'That image could not be read.',
        detail: cause instanceof Error ? cause.message : 'Try a different file.',
      })
    } finally {
      setBusy('idle')
    }
  }

  const headline = unread[0]?.title ?? (logDone ? "You're on track for today" : 'Log due today')
  const body =
    unread[0]?.body ??
    (logDone
      ? 'Log posted. Add a proof-of-work photo when you ship something worth showing.'
      : `Post today's log so ${teamName} knows what moved and what's next.`)

  return (
    <div className="animate-fade-up space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={student.name} />
          <div>
            <h1 className="text-[17px] font-semibold leading-tight tracking-tight text-ink">
              Hi {student.name.split(' ')[0]}
            </h1>
            <p className="text-[11.5px] text-muted">
              {teamName}
              {snapshot ? ` · ${snapshot.rows.length} members · team at ${snapshot.average}%` : ''} · {metrics.percent}% of
              your work done
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Pill tone={logDone ? 'emerald' : 'amber'} dot>
            {logDone ? 'Log posted' : 'Log due'}
          </Pill>
          <Pill tone={photoDone ? 'emerald' : 'amber'} dot>
            {photoDone ? 'Photo posted' : 'Photo due'}
          </Pill>
        </div>
      </header>

      {showBanner ? (
        <section className="card overflow-hidden border-indigo-100 bg-indigo-50/40">
          <div className="flex flex-wrap items-start gap-3 px-4 py-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-indigo-600 ring-1 ring-indigo-100">
              <BellRing size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[13px] font-semibold text-ink">{headline}</h2>
                {unread.length > 0 ? <Pill tone="rose">{unread.length} unread</Pill> : null}
              </div>
              <p className="mt-1 text-[12.5px] leading-5 text-slate-600">{body}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Pill tone={logDone ? 'emerald' : 'amber'} dot>
                  {logDone ? 'Log posted today' : 'Log due today'}
                </Pill>
                <Pill tone={photoDone ? 'emerald' : 'amber'} dot>
                  {photoDone ? 'Photo posted today' : 'Proof photo due today'}
                </Pill>
                <Pill tone="slate">{teamName}</Pill>
                {unread.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium text-indigo-600 transition hover:bg-white"
                  >
                    {expanded ? 'Hide reminders' : `+${unread.length - 1} more reminder${unread.length > 2 ? 's' : ''}`}
                  </button>
                ) : null}
              </div>

              {expanded ? (
                <ul className="mt-2.5 space-y-1.5">
                  {unread.slice(1).map((note) => (
                    <li key={note.id} className="rounded-lg border border-line bg-white px-3 py-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[12px] font-medium text-ink">{note.title}</p>
                        <span className="text-[10.5px] text-faint">{formatRelative(note.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-4 text-muted">{note.body}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={focusLog}>
                <ClipboardList size={13} />
                Update log
              </Button>
              {unread.length > 0 ? (
                <Button size="sm" variant="ghost" onClick={dismissBanner}>
                  Mark read
                </Button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <Section
        step={1}
        title="Team info"
        hint={`${teamName}${team ? ` · ${team.code}` : ''} · ${members.length} members`}
        action={
          <Pill tone={statusMeta.tone} dot>
            {statusMeta.label}
          </Pill>
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-2">
          {members.map((row) => {
            const next = nextDeadline(state, row.student.id)
            const isMe = row.student.id === student.id
            const current = row.tasks.find((task) => !task.done)
            return (
              <div
                key={row.student.id}
                className={cx(
                  'rounded-lg border px-3 py-2.5',
                  isMe ? 'border-indigo-100 bg-indigo-50/40' : 'border-line bg-white',
                )}
              >
                <div className="flex items-center gap-2">
                  <Avatar name={row.student.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-ink">
                      {row.student.name}
                      {isMe ? <span className="ml-1 text-[10px] font-normal text-indigo-600">you</span> : null}
                    </p>
                    <p className="text-[10.5px] text-muted">
                      {row.done}/{row.total} assigned · {row.percent}%
                    </p>
                  </div>
                  <Pill tone={COORDINATION_META[row.coordination].tone}>{COORDINATION_META[row.coordination].label}</Pill>
                </div>
                <ProgressBar value={row.percent} className="mt-2" />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-[10.5px] text-slate-600">
                    {current ? `Working on: ${current.title}` : row.total > 0 ? 'All assigned work done' : 'No work assigned'}
                  </span>
                  {next?.dueDate ? (
                    <Pill tone="slate">{isoToShort(next.dueDate)}</Pill>
                  ) : row.total > 0 && row.done === row.total ? (
                    <Pill tone="emerald">All done</Pill>
                  ) : (
                    <Pill tone="amber">No deadline</Pill>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-3 flex items-center justify-between text-[11.5px] text-muted">
          <span>
            Team progress · {members.reduce((sum, row) => sum + row.done, 0)} of{' '}
            {members.reduce((sum, row) => sum + row.total, 0)} tasks done
          </span>
          <span className="font-semibold text-indigo-600">{snapshot?.average ?? 0}%</span>
        </div>
        <ProgressBar value={snapshot?.average ?? 0} className="mt-1.5" />
      </Section>

      <Section
        step={2}
        title="Work"
        hint="Log what moved, or paste team chat to extract owners and dates"
        action={
          <Pill tone={metrics.percent >= 60 ? 'emerald' : metrics.percent >= 30 ? 'amber' : 'rose'}>
            {metrics.percent}%
          </Pill>
        }
      >
        <label htmlFor="daily-log" className="mb-1.5 block text-[11.5px] font-medium text-slate-600">
          Update today's log
        </label>
        <textarea
          id="daily-log"
          ref={logRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          placeholder={
            'Finished the settings page and pushed it.\n\nOr paste the team chat:\nDiego: I\'ll wire the session refresh UI by Mar 14.\nPriya: someone needs to write the onboarding copy before launch.'
          }
          className="field min-h-[104px] leading-5"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={saveLog} disabled={!draft.trim()}>
            <Sparkles size={13} />
            Save log &amp; extract tasks
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setDraft(
                [
                  'Diego: I finished the auth screens, will wire the session refresh UI by Mar 14.',
                  'Priya: someone needs to write the onboarding copy before launch.',
                  'Aisha: I can take the token revocation tests, due tomorrow.',
                  'Marcus: nobody is covering the App Store screenshots yet.',
                ].join('\n'),
              )
            }
          >
            Paste sample notes
          </Button>
          <span className="ml-auto text-[11px] text-faint">{draft.length} chars</span>
        </div>

        {extracted ? (
          <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-indigo-700">
              <Sparkles size={13} />
              {extracted.tasks.length} commitment{extracted.tasks.length === 1 ? '' : 's'} extracted
              {extracted.unassigned > 0 ? ` · ${extracted.unassigned} unassigned` : ''}
            </div>
            <ul className="mt-2 space-y-1.5">
              {extracted.tasks.map((task) => (
                <li key={`${task.title}-${task.dueDate ?? ''}`} className="flex flex-wrap items-center gap-1.5">
                  <span className="min-w-[140px] flex-1 text-[12px] leading-4 text-slate-700">{task.title}</span>
                  <Pill tone={task.ownerId ? 'indigo' : 'amber'}>{nameOf(task.ownerId) ?? 'Unassigned'}</Pill>
                  {task.dueDate ? <Pill tone="slate">{isoToShort(task.dueDate)}</Pill> : <Pill tone="amber">No date</Pill>}
                </li>
              ))}
            </ul>
            {extracted.clashes.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {extracted.clashes.map((clash) => (
                  <li key={clash} className="flex items-start gap-1.5 text-[11.5px] leading-4 text-rose-700">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                    Deadline clash · {clash}
                  </li>
                ))}
              </ul>
            ) : null}
            {extracted.pastDue > 0 ? (
              <p className="mt-1.5 text-[11.5px] text-amber-700">
                {extracted.pastDue} parsed due date{extracted.pastDue === 1 ? ' is' : 's are'} already in the past — check
                the wording.
              </p>
            ) : null}
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={addExtractedTasks} disabled={added || extracted.tasks.length === 0}>
                <Check size={12} strokeWidth={3} />
                {added ? 'Added to team tasks' : `Add ${extracted.tasks.length} to team tasks`}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setExtracted(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex items-center justify-between text-[11.5px] text-muted">
          <span>
            My work · {metrics.done} of {metrics.total} complete
          </span>
          <span className="font-semibold text-indigo-600">{metrics.percent}%</span>
        </div>
        <ProgressBar value={metrics.percent} className="mt-1.5" />

        <ul className="mt-2 divide-y divide-line">
          {mine.length === 0 ? (
            <li className="py-3 text-[12px] text-muted">No work assigned to you yet. Extract some from your notes.</li>
          ) : (
            mine.map((task) => {
              const tone = dueTone(task.dueDate, task.done)
              return (
                <li key={task.id} className="flex items-start gap-2.5 py-2">
                  <button
                    type="button"
                    aria-pressed={task.done}
                    aria-label={`Mark ${task.title} ${task.done ? 'not done' : 'done'}`}
                    onClick={() => dispatch({ type: 'TOGGLE_TASK', taskId: task.id })}
                    className={cx(
                      'mt-0.5 flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition',
                      task.done
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white hover:border-indigo-400',
                    )}
                  >
                    {task.done ? <Check size={11} strokeWidth={3.5} /> : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cx(
                        'text-[12.5px] leading-5',
                        task.done ? 'text-slate-400 line-through' : 'text-slate-700',
                      )}
                    >
                      {task.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      {task.dueDate ? (
                        <Pill tone={tone === 'slate' ? 'slate' : tone}>{dueLabel(task.dueDate)}</Pill>
                      ) : task.done ? (
                        <Pill tone="slate">No deadline</Pill>
                      ) : (
                        <>
                          <Pill tone="amber">No deadline</Pill>
                          <button
                            type="button"
                            onClick={() => requestDeadline(task)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 transition hover:underline"
                          >
                            <Send size={10} />
                            Ask teacher
                          </button>
                        </>
                      )}
                      {task.source !== 'seed' ? <Pill tone="indigo">New</Pill> : null}
                    </div>
                  </div>
                </li>
              )
            })
          )}
        </ul>

        {claimable.length > 0 ? (
          <div className="mt-3 rounded-lg border border-line bg-slate-50/70 p-3">
            <p className="text-[11.5px] font-medium text-slate-600">Team tasks without an owner ({claimable.length})</p>
            <ul className="mt-1.5 space-y-1.5">
              {claimable.slice(0, 4).map((task) => (
                <li key={task.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-[130px] flex-1 text-[12px] leading-4 text-slate-700">{task.title}</span>
                  {task.dueDate ? <Pill tone="slate">{isoToShort(task.dueDate)}</Pill> : <Pill tone="amber">No date</Pill>}
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({ type: 'CLAIM_TASK', taskId: task.id, studentId: student.id })
                      toast.push({ title: 'Task claimed', description: task.title, tone: 'success' })
                    }}
                    className="text-[11px] font-semibold text-indigo-600 transition hover:underline"
                  >
                    Claim
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {undatedTeam.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2">
            <AlertTriangle size={12} className="text-amber-600" />
            <p className="flex-1 text-[11.5px] text-amber-900">
              {undatedTeam.length} team task{undatedTeam.length === 1 ? ' has' : 's have'} no deadline from your teacher.
            </p>
            <button
              type="button"
              onClick={requestTeamDeadlines}
              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200 transition hover:bg-amber-100"
            >
              <Send size={10} />
              Ask for dates
            </button>
          </div>
        ) : null}
      </Section>

      <Section
        step={3}
        title="Submission"
        hint="Proof of work — hash verified, duplicates blocked"
        action={
          <Pill tone="indigo">
            <Hash size={9} />
            {myPhotos.length}
          </Pill>
        }
      >
        <div className="mb-3 rounded-lg border border-line bg-slate-50/60 px-3 py-2">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">Log submitted today</p>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-4 text-slate-700">
            {todayLog ? todayLog.text : 'No log yet today — post one from the Work panel above.'}
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void handleFile(file)
          }}
        />

        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            const file = event.dataTransfer.files?.[0]
            if (file) void handleFile(file)
          }}
          className={cx(
            'rounded-xl border border-dashed px-4 py-5 text-center transition',
            dragging ? 'border-indigo-400 bg-indigo-50/70' : 'border-slate-300 bg-slate-50/60',
          )}
        >
          <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-white text-indigo-600 ring-1 ring-slate-200">
            {busy === 'idle' ? <Upload size={15} /> : <Loader2 size={15} className="animate-spin" />}
          </span>
          <p className="mt-2 text-[12.5px] font-medium text-slate-700">
            {busy === 'reading'
              ? 'Fingerprinting the image…'
              : busy === 'verifying'
                ? 'Running the visual check…'
                : 'Drop a screenshot or click to upload'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            PNG, JPG or WebP · up to 8 MB · {aiOn === null ? 'verification…' : aiOn ? 'AI visual check on' : 'AI check off · content hash only'}
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2.5"
            onClick={() => fileRef.current?.click()}
            disabled={busy !== 'idle'}
          >
            Choose image
          </Button>
        </div>

        {photoError ? (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
            <div className="flex gap-2">
              <AlertOctagon size={14} className="mt-0.5 shrink-0 text-rose-600" />
              <div className="min-w-0">
                <p className="text-[12px] font-semibold leading-[18px] text-rose-800">{photoError.message}</p>
                {photoError.detail ? (
                  <p className="mt-1 text-[11.5px] leading-4 text-rose-700/80">{photoError.detail}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setPhotoError(null)
                  fileRef.current?.click()
                }}
              >
                Try another image
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPhotoError(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-4 flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-slate-400" />
          <p className="text-[11.5px] font-medium text-slate-600">Verified activity</p>
          <span className="ml-auto text-[10.5px] text-faint">All teams · newest first</span>
        </div>

        <ul className="mt-2 max-h-[300px] divide-y divide-line overflow-y-auto pr-0.5">
          {feed.length === 0 ? (
            <li className="py-6 text-center text-[12px] text-muted">No verified photos yet. Be the first.</li>
          ) : (
            feed.map((photo) => {
              const owner = state.students.find((candidate) => candidate.id === photo.studentId)
              return (
                <li key={photo.id} className="flex gap-2.5 py-2.5">
                  <img
                    src={photo.thumb}
                    alt={`Proof of work from ${owner?.name ?? 'a student'}`}
                    className="h-12 w-16 shrink-0 rounded-md object-cover ring-1 ring-line"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[12px] font-medium text-ink">{owner?.name ?? 'Student'}</p>
                      <span className="shrink-0 rounded border border-indigo-100 bg-indigo-50 px-1 py-px font-mono text-[10px] font-semibold text-indigo-700">
                        {photo.verificationId}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-4 text-slate-600">{photo.summary}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-faint">
                      {formatRelative(photo.createdAt)}
                      <span className="h-1 w-1 rounded-full bg-slate-300" />
                      {photo.aiVerified ? 'AI verified' : 'Hash verified'}
                    </p>
                  </div>
                </li>
              )
            })
          )}
        </ul>

        {state.duplicates.length > 0 ? (
          <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-rose-50/70 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
            <AlertOctagon size={11} />
            {state.duplicates.length} duplicate upload{state.duplicates.length === 1 ? '' : 's'} blocked
          </p>
        ) : null}
      </Section>

      <Section
        step={4}
        title="Team status & deadlines"
        hint={`${teamName} · reviewed against logs, work and dates`}
        action={
          <Pill tone={statusMeta.tone} dot>
            {statusMeta.label}
          </Pill>
        }
      >
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Team progress', value: `${snapshot?.average ?? 0}%` },
            { label: 'Open work', value: String(openTasks.length) },
            { label: 'Overdue', value: String(overdue) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-line bg-white px-2.5 py-2">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-faint">{stat.label}</p>
              <p className="mt-0.5 text-[16px] font-semibold leading-tight text-ink">{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Sparkles size={13} className="text-indigo-600" />
            <p className="text-[12px] font-semibold text-indigo-900">AI team review</p>
            <Pill tone={aiOn ? 'emerald' : 'slate'}>{aiOn ? 'AI on' : 'AI off'}</Pill>
            <Button
              size="sm"
              variant="secondary"
              className="ml-auto"
              onClick={runReview}
              disabled={reviewing}
            >
              {reviewing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {reviewing ? 'Reviewing…' : review ? 'Refresh review' : 'Review team status'}
            </Button>
          </div>

          <p className="mt-2 text-[12px] leading-4 text-slate-700">
            {review ? review.summary : previewReview?.summary}
          </p>
          {previewReview ? (
            <ul className="mt-2 space-y-0.5">
              {previewReview.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-1.5 text-[11px] leading-4 text-slate-500">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-indigo-400" />
                  {bullet}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-[10.5px] text-faint">
            {review
              ? `${review.ai ? 'AI generated' : 'Rule-based'} · shared by ${reviewer ? reviewer.name.split(' ')[0] : 'a student'} ${formatRelative(review.createdAt)} — visible to your teacher.`
              : aiOn
                ? 'Run the review to share an AI summary with your teacher.'
                : 'AI vision/review is not configured, so this summary is generated from your live team data.'}
          </p>
        </div>

        <div className="mt-3">
          <div className="flex items-center gap-1.5">
            <CalendarClock size={12} className="text-slate-400" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Deadlines by member</p>
            <span className="ml-auto text-[10.5px] text-faint">
              {teamNext?.dueDate ? `Team next · ${isoToShort(teamNext.dueDate)}` : 'No team deadline'}
            </span>
          </div>
          <ul className="mt-1.5 divide-y divide-line">
            {members.map((row) => {
              const next = nextDeadline(state, row.student.id)
              const isMe = row.student.id === student.id
              return (
                <li key={row.student.id} className="flex items-center gap-2 py-1.5">
                  <span className={cx('w-24 shrink-0 truncate text-[12px]', isMe ? 'font-medium text-ink' : 'text-slate-700')}>
                    {row.student.name.split(' ')[0]}
                    {isMe ? ' (you)' : ''}
                  </span>
                  {next?.dueDate ? (
                    <>
                      <Pill tone={dueTone(next.dueDate, false)}>{dueLabel(next.dueDate)}</Pill>
                      <span className="min-w-0 flex-1 truncate text-[11px] text-muted">{next.title}</span>
                    </>
                  ) : row.total > 0 && row.done === row.total ? (
                    <>
                      <Pill tone="emerald">All done</Pill>
                      <span className="min-w-0 flex-1 truncate text-[11px] text-muted">no open work</span>
                    </>
                  ) : (
                    <>
                      <Pill tone="amber">No deadline</Pill>
                      <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                        {row.total - row.done} open task{row.total - row.done === 1 ? '' : 's'}
                      </span>
                      {isMe ? (
                        <button
                          type="button"
                          onClick={requestTeamDeadlines}
                          className="text-[10.5px] font-semibold text-indigo-600 transition hover:underline"
                        >
                          Ask teacher
                        </button>
                      ) : null}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </Section>

      <p className="flex items-center gap-1.5 px-1 text-[11px] text-faint">
        <Users size={12} />
        {teamName} · {members.length} members · {myPhotos.length} of your photos verified
      </p>
    </div>
  )
}
