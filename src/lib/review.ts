import type { AppState, Coordination, TeamStatus } from '../types'
import { daysUntil } from './dates'
import { nextDeadline, teamSnapshot } from './derive'

export interface ReviewMember {
  name: string
  percent: number
  done: number
  total: number
  coordination: Coordination
  lastLog: string | null
  nextDue: string | null
}

export interface ReviewInput {
  teamName: string
  status: TeamStatus
  average: number
  openTasks: number
  overdue: number
  dueSoon: number
  missingDeadlines: number
  members: ReviewMember[]
}

export function buildReviewInput(state: AppState, teamId: string): ReviewInput | null {
  const team = state.teams.find((candidate) => candidate.id === teamId)
  if (!team) return null

  const snapshot = teamSnapshot(state, teamId)
  const open = state.tasks.filter((task) => task.teamId === teamId && !task.done)
  const dated = open.filter((task) => task.dueDate)

  return {
    teamName: team.name,
    status: snapshot.status,
    average: snapshot.average,
    openTasks: open.length,
    overdue: dated.filter((task) => (daysUntil(task.dueDate) ?? 0) < 0).length,
    dueSoon: dated.filter((task) => {
      const days = daysUntil(task.dueDate)
      return days !== null && days >= 0 && days <= 3
    }).length,
    missingDeadlines: open.filter((task) => !task.dueDate).length,
    members: snapshot.rows.map((row) => ({
      name: row.student.name,
      percent: row.percent,
      done: row.done,
      total: row.total,
      coordination: row.coordination,
      lastLog: row.lastLogAt,
      nextDue: nextDeadline(state, row.student.id)?.dueDate ?? null,
    })),
  }
}

const STATUS_WORDS: Record<TeamStatus, string> = {
  on: 'is on track',
  attention: 'needs attention',
  behind: 'is behind schedule',
}

export function localReview(input: ReviewInput): { summary: string; bullets: string[] } {
  const weakest = [...input.members].sort((a, b) => a.percent - b.percent)[0]
  const idle = input.members.filter((member) => member.coordination === 'none')

  const opening = `${input.teamName} ${STATUS_WORDS[input.status]} at ${input.average}% average progress, with ${
    input.openTasks
  } open deliverable${input.openTasks === 1 ? '' : 's'}.`

  const parts: string[] = []
  if (weakest) parts.push(`${weakest.name.split(' ')[0]} is furthest behind at ${weakest.percent}%`)
  if (idle.length > 0) {
    parts.push(`${idle.length} member${idle.length === 1 ? ' has' : 's have'} not coordinated in over 5 days`)
  }
  if (input.overdue > 0) {
    parts.push(`${input.overdue} deliverable${input.overdue === 1 ? ' is' : 's are'} already overdue`)
  } else if (input.dueSoon > 0) {
    parts.push(`${input.dueSoon} due within 3 days`)
  }
  if (input.missingDeadlines > 0) {
    parts.push(`${input.missingDeadlines} task${input.missingDeadlines === 1 ? ' has' : 's have'} no deadline`)
  }

  const closing = parts.length
    ? `${parts.slice(0, 3).join('; ')}.`
    : 'Every member has logged recently and no deadline is at risk.'

  return {
    summary: `${opening} ${closing}`,
    bullets: [
      weakest
        ? `Weakest link · ${weakest.name} (${weakest.percent}%, ${weakest.done}/${weakest.total} tasks)`
        : 'Weakest link · no members assigned yet',
      `Deadline risk · ${input.overdue} overdue · ${input.dueSoon} due in 3 days · ${input.missingDeadlines} with no date`,
      `Coordination · ${input.members.length - idle.length} of ${input.members.length} members synced in the last 5 days`,
    ],
  }
}
