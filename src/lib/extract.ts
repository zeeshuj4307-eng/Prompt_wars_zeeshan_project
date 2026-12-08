import type { Student, Task } from '../types'
import { isoToShort, toISODate } from './dates'

export interface ExtractedTask {
  title: string
  ownerId: string | null
  dueDate: string | null
}

export interface ExtractionResult {
  tasks: ExtractedTask[]
  unassigned: number
  clashes: string[]
  pastDue: number
}

const DATE_PATTERN =
  '(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2}|tomorrow|today|next week)'

const COMMITMENT =
  /\b(i'll|i will|i can|i'm going to|i am going to|i've got|we'll|we will|will take|will handle|will own|will do|can take|can handle|owns?|handles?|take[s]? on|agreed to|has to|have to|must|needs? to|someone needs|someone should|nobody|no one|let me)\b/i

const UNASSIGNED_PHRASE = /\b(someone|somebody|nobody|no one|needs? an owner|unassigned|not assigned)\b/i

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

function cleanTitle(raw: string, owner: Student | null): string {
  let title = raw
    .replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/, '')
    .replace(/^[-*•]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/^(so|okay|ok|and|also|then|well|right|quick note|reminder)[,:]\s+/i, '')
    .replace(
      /^(i'll|i will|i can|i'm going to|i am going to|i've got to|we'll|we will|let me|i need to|i have to)\s+/i,
      '',
    )
    .replace(/^(someone needs to|someone should|someone has to|nobody is|no one is|we need to)\s+/i, '')

  if (owner) {
    const first = escapeRegExp(firstName(owner.name))
    title = title.replace(new RegExp(`^${first}\\s+(owns?|will|is|takes?|handles?|agreed to|is going to)\\s+`, 'i'), '')
  }

  title = title.replace(new RegExp(`\\s+(?:due|by|on|before|aiming for|targeting|lands?)\\s+${DATE_PATTERN}$`, 'i'), '')
  title = title.replace(new RegExp(`\\s*[\\(\\[]${DATE_PATTERN}[\\)\\]]\\s*$`, 'i'), '')
  title = title.replace(/\s+(?:—|–|--|·)\s+.*$/, '')
  title = title.replace(/[,;]?\s+(?:aiming for|targeting|happy to|should be done|so we can|which blocks).*$/i, '')
  title = title.replace(/^the\s+/i, '')
  title = title.replace(/[.!,;\s]+$/, '')

  if (!title) return ''
  title = title.charAt(0).toUpperCase() + title.slice(1)
  if (title.length > 88) title = `${title.slice(0, 85).trimEnd()}…`
  return title
}

function parseDue(content: string): string | null {
  const match = new RegExp(DATE_PATTERN, 'i').exec(content)
  if (!match) return null
  return toISODate(match[0])
}

function findMentioned(content: string, roster: Student[]): Student | null {
  const lower = content.toLowerCase()
  for (const student of roster) {
    const first = firstName(student.name).toLowerCase()
    if (first.length > 2 && new RegExp(`\\b${escapeRegExp(first)}\\b`).test(lower)) return student
  }
  return null
}

export function extractCommitments(
  text: string,
  roster: Student[],
  currentStudent: Student,
  existing: Pick<Task, 'title' | 'ownerId' | 'dueDate' | 'done'>[],
): ExtractionResult {
  const tasks: ExtractedTask[] = []
  const seen = new Set(existing.filter((task) => !task.done).map((task) => task.title.trim().toLowerCase()))

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines) {
    let content = line.replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\]\s*/, '')
    let speaker: Student | null = null

    const chat = /^([A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+)?)\s*:\s*(.+)$/.exec(content)
    if (chat) {
      const found = roster.find((student) => firstName(student.name).toLowerCase() === firstName(chat[1]).toLowerCase())
      if (found) {
        speaker = found
        content = chat[2].trim()
      }
    }

    if (content.length < 12) continue
    if (!COMMITMENT.test(content)) continue

    let owner: Student | null = null
    if (UNASSIGNED_PHRASE.test(content)) {
      owner = null
    } else if (speaker && /\b(i|i'll|i'm|i've|my|we|we'll|our)\b/i.test(content)) {
      owner = speaker
    } else {
      owner = findMentioned(content, roster)
      if (!owner && /\b(i'll|i will|i can|i'm|i've)\b/i.test(content)) owner = currentStudent
    }

    const title = cleanTitle(content, owner)
    if (!title || title.length < 6) continue
    const key = title.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    tasks.push({ title, ownerId: owner?.id ?? null, dueDate: parseDue(content) })
    if (tasks.length >= 12) break
  }

  const unassigned = tasks.filter((task) => !task.ownerId).length
  const today = new Date()
  const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const pastDue = tasks.filter((task) => task.dueDate && task.dueDate < todayISO).length

  const clashes: string[] = []
  const combined = [
    ...existing.filter((task) => !task.done).map((task) => ({ ownerId: task.ownerId, dueDate: task.dueDate })),
    ...tasks.map((task) => ({ ownerId: task.ownerId, dueDate: task.dueDate })),
  ]
  const groups = new Map<string, number>()
  for (const item of combined) {
    if (!item.ownerId || !item.dueDate) continue
    const key = `${item.ownerId}|${item.dueDate}`
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  for (const [key, count] of groups) {
    if (count < 2) continue
    const [ownerId, dueDate] = key.split('|')
    const owner = roster.find((student) => student.id === ownerId)
    if (owner) clashes.push(`${owner.name} has ${count} deliverables due ${isoToShort(dueDate)}`)
  }

  return { tasks, unassigned, clashes, pastDue }
}
