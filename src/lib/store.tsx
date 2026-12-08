import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react'
import type {
  AppNotification,
  AppState,
  DuplicateAttempt,
  LogEntry,
  Photo,
  Role,
  Session,
  Student,
  Task,
  Teacher,
  TeamReview,
} from '../types'
import { createInitialState } from './seed'

const STORAGE_KEY = 'commitflow.lite.v4'

function loadState(): AppState {
  const fallback = createInitialState()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<AppState>
    if (!Array.isArray(parsed.teams) || parsed.teams.length === 0) return fallback
    if (!Array.isArray(parsed.students) || parsed.students.length === 0) return fallback
    if (!Array.isArray(parsed.teachers) || parsed.teachers.length === 0) return fallback
    return {
      session: parsed.session ?? null,
      teams: parsed.teams,
      students: parsed.students,
      teachers: parsed.teachers,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      photos: Array.isArray(parsed.photos) ? parsed.photos : [],
      duplicates: Array.isArray(parsed.duplicates) ? parsed.duplicates : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    }
  } catch {
    return fallback
  }
}

export type Action =
  | { type: 'LOGIN'; session: Session; student?: Student; teacher?: Teacher }
  | { type: 'LOGOUT' }
  | { type: 'TOGGLE_TASK'; taskId: string }
  | { type: 'CLAIM_TASK'; taskId: string; studentId: string }
  | { type: 'ADD_TASKS'; tasks: Task[] }
  | { type: 'ADD_LOG'; entry: LogEntry }
  | { type: 'ADD_PHOTO'; photo: Photo }
  | { type: 'ADD_DUPLICATE'; attempt: DuplicateAttempt }
  | { type: 'SEND_REMINDER'; studentIds: string[]; title: string; body: string }
  | { type: 'NOTIFY'; notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'> }
  | { type: 'MARK_READ'; id: string }
  | { type: 'MARK_ALL_READ'; role: Role; studentId?: string }
  | { type: 'SET_DUE'; taskId: string; dueDate: string | null }
  | { type: 'ADD_REVIEW'; review: TeamReview }

function makeId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'LOGIN': {
      const studentExists = action.student
        ? state.students.some((student) => student.id === action.student?.id)
        : true
      const teacherExists = action.teacher
        ? state.teachers.some((teacher) => teacher.id === action.teacher?.id)
        : true
      return {
        ...state,
        session: action.session,
        students: action.student && !studentExists ? [...state.students, action.student] : state.students,
        teachers: action.teacher && !teacherExists ? [...state.teachers, action.teacher] : state.teachers,
      }
    }
    case 'LOGOUT':
      return { ...state, session: null }
    case 'TOGGLE_TASK':
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.taskId ? { ...task, done: !task.done } : task)),
      }
    case 'CLAIM_TASK':
      return {
        ...state,
        tasks: state.tasks.map((task) => (task.id === action.taskId ? { ...task, ownerId: action.studentId } : task)),
      }
    case 'ADD_TASKS':
      return { ...state, tasks: [...state.tasks, ...action.tasks] }
    case 'ADD_LOG':
      return { ...state, logs: [action.entry, ...state.logs] }
    case 'ADD_PHOTO':
      return { ...state, photos: [action.photo, ...state.photos].slice(0, 40) }
    case 'ADD_DUPLICATE':
      return { ...state, duplicates: [action.attempt, ...state.duplicates].slice(0, 20) }
    case 'SEND_REMINDER': {
      const createdAt = new Date().toISOString()
      const notes: AppNotification[] = action.studentIds.map((studentId) => ({
        id: makeId('n'),
        audience: 'student',
        studentId,
        title: action.title,
        body: action.body,
        kind: 'reminder',
        createdAt,
        read: false,
      }))
      return { ...state, notifications: [...notes, ...state.notifications] }
    }
    case 'NOTIFY': {
      const entry: AppNotification = {
        ...action.notification,
        id: makeId('n'),
        createdAt: new Date().toISOString(),
        read: false,
      }
      return { ...state, notifications: [entry, ...state.notifications].slice(0, 60) }
    }
    case 'MARK_READ':
      return {
        ...state,
        notifications: state.notifications.map((note) =>
          note.id === action.id ? { ...note, read: true } : note,
        ),
      }
    case 'MARK_ALL_READ':
      return {
        ...state,
        notifications: state.notifications.map((note) => {
          if (action.role === 'teacher') {
            return note.audience === 'teacher' ? { ...note, read: true } : note
          }
          return note.audience === 'student' && note.studentId === action.studentId ? { ...note, read: true } : note
        }),
      }
    case 'SET_DUE':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id === action.taskId ? { ...task, dueDate: action.dueDate } : task,
        ),
      }
    case 'ADD_REVIEW':
      return { ...state, reviews: [action.review, ...state.reviews].slice(0, 24) }
    default:
      return state
  }
}

interface AppContextValue {
  state: AppState
  dispatch: Dispatch<Action>
  student: Student | null
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)

  useEffect(() => {
    try {
      const { session, teams, students, teachers, tasks, logs, photos, duplicates, notifications, reviews } = state
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ session, teams, students, teachers, tasks, logs, photos, duplicates, notifications, reviews }),
      )
    } catch {
      // Storage can be full or unavailable; the session still works in memory.
    }
  }, [state])

  const value = useMemo<AppContextValue>(() => {
    const student =
      state.session?.role === 'student'
        ? state.students.find((candidate) => candidate.id === state.session?.userId) ?? null
        : null
    return { state, dispatch, student }
  }, [state])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

