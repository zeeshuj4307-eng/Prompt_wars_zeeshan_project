export function buildReminderEmail(options: {
  recipient: string
  teacherName: string
  teamName?: string
}): { subject: string; body: string } {
  const { recipient, teacherName, teamName } = options
  const subject = `CommitFlow reminder — ${teamName ? `${teamName} · ` : ''}deadline & coordination`
  const body = [
    `Hi ${recipient},`,
    '',
    'Quick coordination reminder from CommitFlow:',
    '',
    "- Post today's log so we can see what moved and what's next.",
    '- Upload a proof-of-work photo if you shipped something.',
    '- Flag any deadline clash in the team chat so we can re-plan early.',
    '',
    teamName ? `Team: ${teamName}` : '',
    '',
    'Thanks,',
    teacherName,
  ]
    .filter((line, index, all) => !(line === '' && all[index - 1] === ''))
    .join('\n')
  return { subject, body }
}

export function openMailto(to: string[], subject: string, body: string): void {
  const recipients = to.filter(Boolean).join(',')
  if (!recipients) return
  const href = `mailto:${encodeURIComponent(recipients).replace(/%40/g, '@').replace(/%2C/g, ',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
