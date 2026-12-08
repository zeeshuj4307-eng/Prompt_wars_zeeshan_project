export type Role = 'teacher' | 'student'

export interface Session {
  role: Role
  userId: string
  name: string
  email: string
  teamId: string | null
}

export interface Team {
  id: string
  name: string
  code: string
}

export interface Student {
  id: string
  teamId: string
  name: string
  email: string
}

export interface Teacher {
  id: string
  name: string
  email: string
  title: string
  teamIds: string[]
}

export interface Task {
  id: string
  teamId: string
  ownerId: string | null
  title: string
  dueDate: string | null
  done: boolean
  createdAt: string
  source: 'seed' | 'log' | 'chat'
}

export interface LogEntry {
  id: string
  studentId: string
  teamId: string
  text: string
  kind: 'log' | 'sync'
  createdAt: string
}

export interface Photo {
  id: string
  studentId: string
  teamId: string
  summary: string
  verificationId: string
  createdAt: string
  thumb: string
  hash: string
  phash: string
  aiVerified: boolean
}

export interface DuplicateAttempt {
  id: string
  studentId: string
  originalPhotoId: string
  createdAt: string
}

export type NotificationKind = 'reminder' | 'deadline' | 'submission' | 'system'

export interface AppNotification {
  id: string
  audience: 'teacher' | 'student'
  studentId?: string
  teamId?: string
  title: string
  body: string
  kind: NotificationKind
  createdAt: string
  read: boolean
}

export interface TeamReview {
  id: string
  teamId: string
  byId: string | null
  summary: string
  status: TeamStatus
  ai: boolean
  createdAt: string
}

export interface AppState {
  session: Session | null
  teams: Team[]
  students: Student[]
  teachers: Teacher[]
  tasks: Task[]
  logs: LogEntry[]
  photos: Photo[]
  duplicates: DuplicateAttempt[]
  notifications: AppNotification[]
  reviews: TeamReview[]
}

export type TeamStatus = 'on' | 'attention' | 'behind'
export type Coordination = 'active' | 'low' | 'none'
