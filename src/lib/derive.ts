import type { AppState, Coordination, Student, TeamReview, TeamStatus, Task } from '../types'
import { daysSince, daysUntil, isToday } from './dates'

export const COORDINATION_META: Record<Coordination, { label: string; tone: 'emerald' | 'amber' | 'rose' }> = {
  active: { label: 'Active', tone: 'emerald' },
  low: { label: 'Low sync', tone: 'amber' },
  none: { label: 'Not coordinating', tone: 'rose' },
}

export const TEAM_STATUS_META: Record<TeamStatus, { label: string; tone: 'emerald' | 'amber' | 'rose' }> = {
  on: { label: 'On track', tone: 'emerald' },
  attention: { label: 'Needs attention', tone: 'amber' },
  behind: { label: 'Behind schedule', tone: 'rose' },
}

export function lastLogAt(state: AppState, studentId: string): string | null {
  let latest: string | null = null
  for (const log of state.logs) {
    if (log.studentId !== studentId) continue
    if (!latest || log.createdAt > latest) latest = log.createdAt
  }
  return latest
}

export function lastPhotoAt(state: AppState, studentId: string): string | null {
  let latest: string | null = null
  for (const photo of state.photos) {
    if (photo.studentId !== studentId) continue
    if (!latest || photo.createdAt > latest) latest = photo.createdAt
  }
  return latest
}

export function coordinationOf(lastActivity: string | null): Coordination {
  if (!lastActivity) return 'none'
  const days = daysSince(lastActivity)
  if (days === null) return 'none'
  if (days <= 2) return 'active'
  if (days <= 5) return 'low'
  return 'none'
}

export interface StudentMetrics {
  student: Student
  total: number
  done: number
  percent: number
  lastLogAt: string | null
  lastPhotoAt: string | null
  coordination: Coordination
  tasks: Task[]
}

export function studentMetrics(state: AppState, student: Student): StudentMetrics {
  const tasks = state.tasks.filter((task) => task.ownerId === student.id)
  const done = tasks.filter((task) => task.done).length
  const logs = lastLogAt(state, student.id)
  const photos = lastPhotoAt(state, student.id)
  const activity = [logs, photos].filter(Boolean).sort().reverse()[0] ?? null
  return {
    student,
    total: tasks.length,
    done,
    percent: tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0,
    lastLogAt: logs,
    lastPhotoAt: photos,
    coordination: coordinationOf(activity),
    tasks,
  }
}

export interface TeamSnapshot {
  teamId: string
  rows: StudentMetrics[]
  average: number
  status: TeamStatus
}

export function teamSnapshot(state: AppState, teamId: string): TeamSnapshot {
  const members = state.students.filter((student) => student.teamId === teamId)
  const rows = members.map((student) => studentMetrics(state, student))
  const average = rows.length > 0 ? Math.round(rows.reduce((sum, row) => sum + row.percent, 0) / rows.length) : 0
  const hasNever = rows.some((row) => !row.lastLogAt && !row.lastPhotoAt)
  const stalled = rows.filter((row) => row.percent < 30).length
  let status: TeamStatus = 'on'
  if (average < 40 || hasNever || stalled >= 2) status = 'behind'
  else if (average < 60 || rows.some((row) => row.coordination !== 'active')) status = 'attention'
  return { teamId, rows, average, status }
}

export interface AlertItem {
  id: string
  tone: 'amber' | 'rose'
  text: string
}

export function buildAlerts(state: AppState, teamIds?: string[]): AlertItem[] {
  const alerts: AlertItem[] = []
  const teams = teamIds ? state.teams.filter((team) => teamIds.includes(team.id)) : state.teams
  const students = teamIds ? state.students.filter((student) => teamIds.includes(student.teamId)) : state.students

  for (const student of students) {
    const log = lastLogAt(state, student.id)
    const days = daysSince(log)
    if (!log) {
      alerts.push({ id: `never-${student.id}`, tone: 'rose', text: `${student.name} has never posted a log update.` })
    } else if (days !== null && days > 5) {
      alerts.push({
        id: `stale-${student.id}`,
        tone: 'amber',
        text: `${student.name} hasn't updated a log in ${Math.floor(days)} days.`,
      })
    }
  }

  for (const team of teams) {
    const open = state.tasks.filter((task) => task.teamId === team.id && !task.done && task.dueDate)
    const dueSoon = open.filter((task) => {
      const days = daysUntil(task.dueDate)
      return days !== null && days <= 3
    })
    const overdue = dueSoon.filter((task) => (daysUntil(task.dueDate) ?? 0) < 0)
    const undated = tasksWithoutDeadline(state, team.id)
    if (undated.length > 0) {
      alerts.push({
        id: `undated-${team.id}`,
        tone: 'amber',
        text: `${team.name}: ${undated.length} task${undated.length === 1 ? '' : 's'} ${undated.length === 1 ? 'is' : 'are'} missing a deadline — add a date so it does not slip.`,
      })
    }
    if (dueSoon.length > 0) {
      alerts.push({
        id: `due-${team.id}`,
        tone: overdue.length > 0 ? 'rose' : 'amber',
        text: `${team.name}: ${dueSoon.length} deliverable${dueSoon.length === 1 ? '' : 's'} due within 3 days${overdue.length > 0 ? ` · ${overdue.length} overdue` : ''}.`,
      })
    }
  }

  const unassigned = state.tasks.filter(
    (task) => !task.ownerId && !task.done && (!teamIds || teamIds.includes(task.teamId)),
  )
  if (unassigned.length > 0) {
    alerts.push({
      id: 'unassigned',
      tone: 'amber',
      text: `${unassigned.length} team task${unassigned.length === 1 ? '' : 's'} still ha${unassigned.length === 1 ? 's' : 've'} no owner.`,
    })
  }

  if (state.duplicates.length > 0) {
    alerts.push({
      id: 'duplicates',
      tone: 'rose',
      text: `${state.duplicates.length} duplicate photo upload${state.duplicates.length === 1 ? '' : 's'} blocked by verification.`,
    })
  }

  const severity = { rose: 0, amber: 1 }
  return alerts.sort((a, b) => severity[a.tone] - severity[b.tone])
}

export function tasksWithoutDeadline(state: AppState, teamId?: string): Task[] {
  return state.tasks.filter(
    (task) => !task.done && !task.dueDate && (teamId === undefined || task.teamId === teamId),
  )
}

export function nextDeadline(state: AppState, ownerId: string): Task | null {
  const open = state.tasks
    .filter((task) => task.ownerId === ownerId && !task.done && task.dueDate)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  return open[0] ?? null
}

export function teamNextDeadline(state: AppState, teamId: string): Task | null {
  const open = state.tasks
    .filter((task) => task.teamId === teamId && !task.done && task.dueDate)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
  return open[0] ?? null
}

export function latestReview(state: AppState, teamId: string): TeamReview | null {
  const list = state.reviews
    .filter((review) => review.teamId === teamId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return list[0] ?? null
}

export function latestLog(state: AppState, studentId: string): string | null {
  const list = state.logs
    .filter((log) => log.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return list[0]?.text ?? null
}

export function behindStudents(state: AppState, teamIds?: string[]): StudentMetrics[] {
  return state.students
    .filter((student) => !teamIds || teamIds.includes(student.teamId))
    .map((student) => studentMetrics(state, student))
    .filter((row) => row.percent < 50 || row.coordination === 'none')
}

export function loggedToday(state: AppState, studentId: string): boolean {
  return state.logs.some((log) => log.studentId === studentId && isToday(log.createdAt))
}

export function photoToday(state: AppState, studentId: string): boolean {
  return state.photos.some((photo) => photo.studentId === studentId && isToday(photo.createdAt))
}

export function dueTone(dueDate: string | null, done: boolean): 'rose' | 'amber' | 'slate' {
  if (!dueDate || done) return 'slate'
  const days = daysUntil(dueDate)
  if (days === null) return 'slate'
  if (days < 0) return 'rose'
  if (days <= 2) return 'amber'
  return 'slate'
}

export function dueLabel(dueDate: string | null): string {
  if (!dueDate) return 'No due date'
  const days = daysUntil(dueDate)
  if (days === null) return dueDate
  if (days < 0) return `${Math.abs(days)}d overdue`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days}d`
}
