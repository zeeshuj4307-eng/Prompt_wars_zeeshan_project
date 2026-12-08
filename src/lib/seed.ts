import type {
  AppNotification,
  AppState,
  LogEntry,
  Photo,
  Student,
  Task,
  Team,
  Teacher,
  TeamReview,
} from '../types'

const TEACHERS: Teacher[] = [
  {
    id: 'tc-amara',
    name: 'Dr. Amara Osei',
    email: 'amara.osei@northwind.edu',
    title: 'Design & product faculty',
    teamIds: ['t-alpha', 't-beta'],
  },
  {
    id: 'tc-raj',
    name: 'Prof. Raj Mehta',
    email: 'raj.mehta@northwind.edu',
    title: 'Engineering faculty',
    teamIds: ['t-gamma'],
  },
  {
    id: 'tc-sofia',
    name: 'Dr. Sofia Lindqvist',
    email: 'sofia.lindqvist@northwind.edu',
    title: 'Programme lead · all teams',
    teamIds: ['t-alpha', 't-beta', 't-gamma'],
  },
]

export const DEMO_TEACHER = TEACHERS[0]
export const DEMO_STUDENT_ID = 'st-diego'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function isoDate(offsetDays: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString()
}

function daysAgo(days: number): string {
  return hoursAgo(days * 24)
}

function demoThumb(label: string, from: string, to: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="160" height="120" fill="url(#g)"/><rect x="18" y="22" width="124" height="8" rx="4" fill="white" opacity="0.55"/><rect x="18" y="40" width="92" height="8" rx="4" fill="white" opacity="0.4"/><rect x="18" y="58" width="110" height="8" rx="4" fill="white" opacity="0.3"/><text x="18" y="98" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="600" fill="white" opacity="0.9">${label}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const TEAMS: Team[] = [
  { id: 't-alpha', name: 'Team Alpha', code: 'ALPHA-1' },
  { id: 't-beta', name: 'Team Beta', code: 'BETA-2' },
  { id: 't-gamma', name: 'Team Gamma', code: 'GAMMA-3' },
]

const STUDENTS: Student[] = [
  { id: 'st-aisha', teamId: 't-alpha', name: 'Aisha Khan', email: 'aisha@student.edu' },
  { id: 'st-diego', teamId: 't-alpha', name: 'Diego Alvarez', email: 'diego@student.edu' },
  { id: 'st-priya', teamId: 't-alpha', name: 'Priya Nair', email: 'priya@student.edu' },
  { id: 'st-marcus', teamId: 't-alpha', name: 'Marcus Lee', email: 'marcus@student.edu' },
  { id: 'st-jonas', teamId: 't-alpha', name: 'Jonas Weber', email: 'jonas@student.edu' },
  { id: 'st-lena', teamId: 't-beta', name: 'Lena Ortiz', email: 'lena@student.edu' },
  { id: 'st-sam', teamId: 't-beta', name: 'Sam Chen', email: 'sam@student.edu' },
  { id: 'st-noor', teamId: 't-beta', name: 'Noor Haddad', email: 'noor@student.edu' },
  { id: 'st-yuki', teamId: 't-beta', name: 'Yuki Tanaka', email: 'yuki@student.edu' },
  { id: 'st-mei', teamId: 't-beta', name: 'Mei Lin', email: 'mei@student.edu' },
  { id: 'st-tariq', teamId: 't-gamma', name: 'Tariq Aziz', email: 'tariq@student.edu' },
  { id: 'st-hana', teamId: 't-gamma', name: 'Hana Yusuf', email: 'hana@student.edu' },
  { id: 'st-omar', teamId: 't-gamma', name: 'Omar Farouk', email: 'omar@student.edu' },
  { id: 'st-elena', teamId: 't-gamma', name: 'Elena Petrova', email: 'elena@student.edu' },
  { id: 'st-ibrahim', teamId: 't-gamma', name: 'Ibrahim Sule', email: 'ibrahim@student.edu' },
]

let taskSequence = 0

function task(
  teamId: string,
  ownerId: string | null,
  title: string,
  done: boolean,
  dueOffset: number | null,
): Task {
  taskSequence += 1
  return {
    id: `k${taskSequence}`,
    teamId,
    ownerId,
    title,
    dueDate: dueOffset === null ? null : isoDate(dueOffset),
    done,
    createdAt: daysAgo(10),
    source: 'seed',
  }
}

const TASKS: Task[] = [
  task('t-alpha', 'st-aisha', 'Ship the authentication API', true, -3),
  task('t-alpha', 'st-aisha', 'Add session refresh endpoint', true, -1),
  task('t-alpha', 'st-aisha', 'Token revocation tests', true, 2),
  task('t-alpha', 'st-aisha', 'Handle auth error states', false, 4),
  task('t-alpha', 'st-diego', 'Build the settings page', true, 0),
  task('t-alpha', 'st-diego', 'Build the auth screens', true, -1),
  task('t-alpha', 'st-diego', 'Wire the session refresh UI', false, 2),
  task('t-alpha', 'st-diego', 'Add settings form validation', false, 6),
  task('t-alpha', 'st-priya', 'Finalise App Store review notes', true, -2),
  task('t-alpha', 'st-priya', 'Submit the build for review', true, 0),
  task('t-alpha', 'st-priya', 'Update the launch checklist', true, 1),
  task('t-alpha', 'st-marcus', 'Publish the design system tokens', true, -5),
  task('t-alpha', 'st-marcus', 'Capture App Store screenshots', false, 4),
  task('t-alpha', 'st-marcus', 'Clean up the icon set', false, 8),
  task('t-alpha', 'st-marcus', 'Accessibility pass on onboarding', false, 9),
  task('t-alpha', null, 'Write the onboarding copy', false, null),
  task('t-alpha', 'st-jonas', 'Write the release notes', true, -1),
  task('t-alpha', 'st-jonas', 'Fix the onboarding typos', true, -3),
  task('t-alpha', 'st-jonas', 'Add crash reporting', false, 5),

  task('t-beta', 'st-lena', 'Write the landing page copy', true, -2),
  task('t-beta', 'st-lena', 'Review the RSVP form', true, -1),
  task('t-beta', 'st-lena', 'Prepare the sponsor deck', true, 1),
  task('t-beta', 'st-lena', 'Confirm venue capacity', false, null),
  task('t-beta', 'st-lena', 'Run the check-in rehearsal', false, 5),
  task('t-beta', 'st-sam', 'Draft the RSVP API contract', true, -4),
  task('t-beta', 'st-sam', 'Merge the attendee schema', true, -1),
  task('t-beta', 'st-sam', 'Implement RSVP API endpoints', false, 1),
  task('t-beta', 'st-sam', 'Load test 500 RSVPs', false, 4),
  task('t-beta', 'st-sam', 'Dry-run the deploy', false, 6),
  task('t-beta', 'st-noor', 'Design the schedule page', true, -5),
  task('t-beta', 'st-noor', 'Write speaker bios', true, -3),
  task('t-beta', 'st-noor', 'Schedule sponsor emails', true, -1),
  task('t-beta', 'st-noor', 'Build the FAQ section', true, 1),
  task('t-beta', 'st-noor', 'Draft social launch posts', false, 7),
  task('t-beta', null, 'Confirm the venue booking', false, 1),
  task('t-beta', 'st-yuki', 'Set up the event Wi-Fi plan', true, -1),
  task('t-beta', 'st-yuki', 'Draft the volunteer rota', true, -2),
  task('t-beta', 'st-yuki', 'Test the check-in kiosk', false, 3),
  task('t-beta', 'st-yuki', 'Collect sponsor logo files', false, null),
  task('t-beta', 'st-mei', 'Design the check-in screens', true, -2),
  task('t-beta', 'st-mei', 'Export the attendee list', true, -1),

  task('t-gamma', 'st-tariq', 'Write the motor control firmware', false, 3),
  task('t-gamma', 'st-tariq', 'Build the wiring harness', false, 5),
  task('t-gamma', 'st-tariq', 'Draft the safety checklist', false, 2),
  task('t-gamma', 'st-tariq', 'Run the bench test', false, 8),
  task('t-gamma', 'st-hana', 'Finish the CAD drawings', true, -2),
  task('t-gamma', 'st-hana', 'Design the sensor mount', false, 3),
  task('t-gamma', 'st-hana', 'Print the brackets', false, 2),
  task('t-gamma', 'st-hana', 'Write the assembly guide', false, 7),
  task('t-gamma', 'st-hana', 'Record the demo walkthrough', false, 9),
  task('t-gamma', 'st-omar', 'Calibrate the sensors', true, -3),
  task('t-gamma', 'st-omar', 'Tune the control loop', true, -1),
  task('t-gamma', 'st-omar', 'Build the test rig', false, 4),
  task('t-gamma', 'st-omar', 'Analyse the test logs', false, 6),
  task('t-gamma', 'st-omar', 'Prepare the review deck', false, 10),
  task('t-gamma', null, 'Book the fab lab slot', false, null),
  task('t-gamma', 'st-elena', 'Order the motor drivers', true, -2),
  task('t-gamma', 'st-elena', 'Solder the sensor board', false, 2),
  task('t-gamma', 'st-elena', 'Document the wiring loom', false, null),
  task('t-gamma', 'st-ibrahim', 'Source the battery pack', true, -2),
  task('t-gamma', 'st-ibrahim', 'Mount the motor brackets', false, 3),
  task('t-gamma', 'st-ibrahim', 'Run the range test', false, 6),
]

const LOGS: LogEntry[] = [
  { id: 'l1', studentId: 'st-aisha', teamId: 't-alpha', text: 'Finished the auth API tests and pushed the session refresh fix.', kind: 'log', createdAt: hoursAgo(4) },
  { id: 'l2', studentId: 'st-diego', teamId: 't-alpha', text: 'Settings page is close — form validation is the last piece.', kind: 'log', createdAt: daysAgo(3) },
  { id: 'l3', studentId: 'st-priya', teamId: 't-alpha', text: 'Review notes are in the submission doc; build sent for review.', kind: 'log', createdAt: hoursAgo(26) },
  { id: 'l4', studentId: 'st-marcus', teamId: 't-alpha', text: 'Design tokens are published to the library.', kind: 'log', createdAt: daysAgo(9) },
  { id: 'l5', studentId: 'st-lena', teamId: 't-beta', text: 'Landing copy signed off and the RSVP form reviewed.', kind: 'log', createdAt: hoursAgo(6) },
  { id: 'l6', studentId: 'st-sam', teamId: 't-beta', text: 'API contract agreed and the attendee schema merged.', kind: 'log', createdAt: hoursAgo(40) },
  { id: 'l7', studentId: 'st-noor', teamId: 't-beta', text: 'Speaker bios locked and sponsor emails scheduled.', kind: 'log', createdAt: hoursAgo(3) },
  { id: 'l8', studentId: 'st-hana', teamId: 't-gamma', text: 'CAD drawings finished, waiting on review before printing.', kind: 'log', createdAt: daysAgo(7) },
  { id: 'l9', studentId: 'st-omar', teamId: 't-gamma', text: 'Control loop calibrated on the bench rig.', kind: 'log', createdAt: daysAgo(4) },
  { id: 'l10', studentId: 'st-yuki', teamId: 't-beta', text: 'Volunteer rota drafted; check-in kiosk test is next.', kind: 'log', createdAt: hoursAgo(30) },
  { id: 'l11', studentId: 'st-elena', teamId: 't-gamma', text: 'Motor drivers ordered, sensor board soldering starts tomorrow.', kind: 'log', createdAt: daysAgo(3) },
  { id: 'l12', studentId: 'st-jonas', teamId: 't-alpha', text: 'Release notes drafted and the onboarding typos are fixed.', kind: 'log', createdAt: hoursAgo(5) },
  { id: 'l13', studentId: 'st-mei', teamId: 't-beta', text: 'Check-in screens are designed and the attendee export works.', kind: 'log', createdAt: hoursAgo(20) },
  { id: 'l14', studentId: 'st-ibrahim', teamId: 't-gamma', text: 'Battery pack sourced; motor brackets go on tomorrow.', kind: 'log', createdAt: daysAgo(2) },
]

const PHOTOS: Photo[] = [
  {
    id: 'p1',
    studentId: 'st-aisha',
    teamId: 't-alpha',
    summary: 'Verified: session refresh endpoint returning 200s in the API test runner',
    verificationId: 'VER-8F2A-C1',
    createdAt: hoursAgo(26),
    thumb: demoThumb('API TEST RUN', '#4f46e5', '#818cf8'),
    hash: '8f2a'.repeat(16),
    phash: '10110010'.repeat(8),
    aiVerified: true,
  },
  {
    id: 'p2',
    studentId: 'st-noor',
    teamId: 't-beta',
    summary: 'Verified: event schedule page with speaker cards and RSVP button',
    verificationId: 'VER-4C9B-D2',
    createdAt: hoursAgo(40),
    thumb: demoThumb('SCHEDULE UI', '#0f766e', '#14b8a6'),
    hash: '4c9b'.repeat(16),
    phash: '01001101'.repeat(8),
    aiVerified: true,
  },
  {
    id: 'p3',
    studentId: 'st-lena',
    teamId: 't-beta',
    summary: 'Verified: landing page hero with sponsor logo strip',
    verificationId: 'VER-7A3E-B4',
    createdAt: hoursAgo(5),
    thumb: demoThumb('LANDING PAGE', '#7c3aed', '#a78bfa'),
    hash: '7a3e'.repeat(16),
    phash: '11001010'.repeat(8),
    aiVerified: true,
  },
]

const NOTIFICATIONS: AppNotification[] = [
  {
    id: 'n1',
    audience: 'teacher',
    title: '3 students are behind on logs',
    body: 'Marcus, Tariq and Hana have not posted a log in over a week.',
    kind: 'system',
    createdAt: hoursAgo(2),
    read: false,
  },
  {
    id: 'n2',
    audience: 'student',
    studentId: 'st-diego',
    teamId: 't-alpha',
    title: 'Deadline & coordination reminder',
    body: 'Your teacher flagged the settings page (due in 2 days) and your last log was 3 days ago.',
    kind: 'reminder',
    createdAt: hoursAgo(3),
    read: false,
  },
  {
    id: 'n3',
    audience: 'student',
    studentId: 'st-marcus',
    teamId: 't-alpha',
    title: 'Log update overdue',
    body: 'It has been 9 days since your last update. Post a log today.',
    kind: 'reminder',
    createdAt: daysAgo(1),
    read: false,
  },
  {
    id: 'n4',
    audience: 'student',
    studentId: 'st-tariq',
    teamId: 't-gamma',
    title: 'Kick-off check-in',
    body: 'Post your first log so your team can see where the firmware work stands.',
    kind: 'system',
    createdAt: daysAgo(2),
    read: false,
  },
]

const REVIEWS: TeamReview[] = [
  {
    id: 'r1',
    teamId: 't-gamma',
    byId: 'st-omar',
    summary:
      'Team Gamma is behind schedule at 20% average progress, with 12 open deliverables. Tariq Aziz has not logged any work this week, and one task still has no deadline.',
    status: 'behind',
    ai: false,
    createdAt: daysAgo(1),
  },
]

export function createInitialState(): AppState {
  return {
    session: null,
    teams: TEAMS.map((team) => ({ ...team })),
    students: STUDENTS.map((student) => ({ ...student })),
    teachers: TEACHERS.map((teacher) => ({ ...teacher, teamIds: [...teacher.teamIds] })),
    tasks: TASKS.map((entry) => ({ ...entry })),
    logs: LOGS.map((entry) => ({ ...entry })),
    photos: PHOTOS.map((entry) => ({ ...entry })),
    duplicates: [],
    notifications: NOTIFICATIONS.map((entry) => ({ ...entry })),
    reviews: REVIEWS.map((entry) => ({ ...entry })),
  }
}
