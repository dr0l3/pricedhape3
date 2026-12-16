import express from 'express'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { openLibrary } from './db.mjs'
import { catalog, categories, DAY, LOAN_DURATION } from './catalog.mjs'

const deriveKey = promisify(scrypt)
const sessionTime = 30 * DAY

function reject(status, message) {
  throw Object.assign(new Error(message), { status })
}

function field(value, min, max, label) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    reject(400, `${label} must be between ${min} and ${max} characters.`)
  }
  return value.trim()
}

export function library({ filename, demo = true, clock = Date.now }) {
  const db = openLibrary(filename, demo, clock())
  const api = express.Router()
  // Existing multi-account libraries require an explicit choice of operator.
  function operator() {
    if (demo) return db.prepare('SELECT id FROM members ORDER BY id LIMIT 1').get()?.id
    if (process.env.VOLUNTEER_NAME)
      return db
        .prepare('SELECT id FROM members WHERE password IS NOT NULL AND name = ?')
        .get(process.env.VOLUNTEER_NAME)?.id
    const accounts = db.prepare('SELECT id FROM members WHERE password IS NOT NULL LIMIT 2').all()
    return accounts.length === 1 ? accounts[0].id : null
  }
  const needsSetup = () => !demo && !db.prepare('SELECT 1 FROM members WHERE password IS NOT NULL').get()

  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET' && (!req.is('application/json') || req.get('Sec-Fetch-Site') === 'cross-site')) {
      reject(403, 'Use the library to make changes.')
    }
    const token = req.headers.cookie?.match(/(?:^|; *)toolshare=([a-f0-9]{64})\b/)?.[1]
    const session =
      token && db.prepare('SELECT member FROM sessions WHERE token = ? AND expires > ?').get(token, clock())
    const manager = operator()
    req.member = demo || session?.member === manager ? (manager ?? null) : null
    req.signIn = (id) => {
      const sessionKey = randomBytes(32).toString('hex')
      db.prepare('DELETE FROM sessions WHERE token = ? OR expires <= ?').run(token ?? '', clock())
      db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sessionKey, id, clock() + sessionTime)
      res.cookie('toolshare', sessionKey, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.secure || process.env.SECURE_COOKIE === 'true',
        maxAge: sessionTime,
      })
      req.member = id
    }
    next()
  })
  api.use(express.json({ limit: '1mb' }))

  function state(req, res) {
    const member =
      db.prepare('SELECT id, name, avatar, seen FROM members WHERE id = ?').get(req.member) ?? null
    const tools = db
      .prepare(
        `SELECT t.id, name, category, description, location, image,
      EXISTS(SELECT 1 FROM saved WHERE member = ? AND tool = t.id) as saved
      FROM tools t ORDER BY CASE WHEN t.id > ? THEN -t.id ELSE t.id END`,
      )
      .all(req.member, demo ? catalog.length : 0)
    const loans = db
      .prepare(
        `SELECT l.*, m.name as borrower, m.avatar FROM loans l
      JOIN members m ON l.member = m.id
      WHERE ? OR (l.returned IS NULL AND l.canceled IS NULL) ORDER BY l.borrowed DESC`,
      )
      .all(member ? 1 : 0)
    if (!member) {
      for (const tool of tools) tool.location = ''
      for (const loan of loans) {
        loan.borrower = ''
        loan.avatar = null
        loan.member = null
      }
    }
    res.json({
      member,
      tools,
      loans,
      now: clock(),
      duration: LOAN_DURATION,
      demo,
      needsSetup: needsSetup(),
      categories,
      images: catalog.map(([image, name, category]) => ({ image, name, category })),
    })
  }

  api.get('/library', state)
  api.get('/photo/:id', (req, res) => {
    const row = db.prepare('SELECT photo FROM tools WHERE id = ?').get(req.params.id)
    if (!row?.photo) reject(404, 'Photo not found.')
    res.set('Cache-Control', 'public, max-age=86400').set('X-Content-Type-Options', 'nosniff')
    res.type('image/jpeg').send(Buffer.from(row.photo))
  })

  api.post('/session', async (req, res) => {
    const { action, password } = req.body
    if (demo) reject(403, 'Demo mode uses one volunteer.')
    if (action === 'logout') {
      req.signIn(null)
    } else if (action === 'register' || action === 'login') {
      const name = field(req.body.name, 2, 50, 'Name')
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        reject(400, 'Use a password of 8 to 128 characters.')
      }
      if (action === 'register') {
        const salt = randomBytes(16).toString('hex')
        const hash = await deriveKey(password, salt, 64)
        if (!needsSetup() || (process.env.VOLUNTEER_NAME && name !== process.env.VOLUNTEER_NAME))
          reject(403, 'Only one volunteer account is allowed.')
        const added = db
          .prepare('INSERT OR IGNORE INTO members(name, password) VALUES (?, ?)')
          .run(name, salt + '.' + hash.toString('hex'))
        if (!added.changes) reject(409, 'That name is taken. Add an initial or sign in.')
        req.signIn(added.lastInsertRowid)
      } else {
        const person = db.prepare('SELECT id, password FROM members WHERE name = ?').get(name)
        const [salt, saved] = person?.password?.split('.') || []
        const key = await deriveKey(password, salt || 'missing', 64)
        if (person?.id !== operator() || !saved || !timingSafeEqual(key, Buffer.from(saved, 'hex')))
          reject(401, 'Check your name and password.')
        req.signIn(person.id)
      }
    } else reject(400, 'Unknown account action.')
    state(req, res)
  })

  api.use((req, res, next) => {
    if (!req.member) reject(401, 'Sign in to continue.')
    if (req.body?.member !== req.member) reject(409, 'Your profile changed. Please try again.')
    next()
  })

  api.post('/tools', (req, res) => {
    const name = field(req.body.name, 2, 60, 'Tool name')
    const location = field(req.body.location, 1, 80, 'Pickup spot')
    const description = field(req.body.description ?? '', 0, 500, 'Description')
    const { category, image } = req.body
    if (!categories.includes(category)) reject(400, 'Pick a category.')
    let data = null
    if (image === 'photo') {
      const photo = field(req.body.photo, 4, 900000, 'Photo')
      data = Buffer.from(photo, 'base64')
      if (!data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) reject(400, 'Choose a JPEG image.')
    } else if (!catalog.some((row) => row[0] === image)) reject(400, 'Pick an illustration or photo.')
    db.prepare(
      'INSERT INTO tools (name, location, description, category, image, photo) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(name, location, description, category, image, data)
    state(req, res)
  })

  api.post('/seen', (req, res) => {
    db.prepare('UPDATE members SET seen = ? WHERE id = ?').run(clock(), req.member)
    state(req, res)
  })

  api.param('tool', (req, res, next, id) => {
    if (!db.prepare('SELECT 1 FROM tools WHERE id = ?').get(id)) reject(404, 'Tool not found.')
    next()
  })
  api.post('/tools/:tool/saved', (req, res) => {
    db.prepare(
      req.body.saved === true
        ? 'INSERT OR IGNORE INTO saved VALUES (?, ?)'
        : 'DELETE FROM saved WHERE member = ? AND tool = ?',
    ).run(req.member, req.params.tool)
    state(req, res)
  })
  function schedule(body, now) {
    const { startAt = now, dueAt = startAt + LOAN_DURATION } = body
    if (
      ![startAt, dueAt].every(
        (value) => Number.isSafeInteger(value) && Number.isFinite(new Date(value).getTime()),
      ) ||
      dueAt <= startAt
    )
      reject(400, 'Choose a due date after the start date.')
    if (body.collected === true && startAt > now) reject(400, 'Pickup cannot be in the future.')
    return [startAt, dueAt]
  }
  api.post('/tools/:tool/schedule', (req, res) => {
    const [start, due] = schedule(req.body, clock())
    const result = db
      .prepare(
        `UPDATE loans SET borrowed=?, due=? WHERE id=? AND tool=? AND returned IS NULL
      AND canceled IS NULL AND (pickedUp IS NULL OR pickedUp >= ?)`,
      )
      .run(start, due, req.body.loan ?? null, req.params.tool, start)
    if (!result.changes) reject(409, 'Check that the loan is active and starts no later than pickup.')
    state(req, res)
  })
  api.post('/tools/:tool/borrow', (req, res) => {
    const name = field(req.body.borrower, 2, 50, 'Borrower name')
    const [start, due] = schedule(req.body, clock())
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare('INSERT OR IGNORE INTO members(name) VALUES (?)').run(name)
      const result = db
        .prepare(
          `INSERT OR IGNORE INTO loans(tool,member,borrowed,due,pickedUp)
        SELECT ?,id,?,?,? FROM members WHERE name = ?`,
        )
        .run(req.params.tool, start, due, req.body.collected === true ? start : null, name)
      if (!result.changes) reject(409, 'This tool already has an active loan.')
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    state(req, res)
  })
  // Match the exact loan and its current state in the same write, even across tabs.
  const transitions = [
    ['pickup', 'pickedUp', 'pickedUp IS NULL AND borrowed <= ?'],
    ['cancel', 'canceled', 'pickupRequired = 1 AND pickedUp IS NULL'],
    ['return', 'returned', '(pickupRequired = 0 OR pickedUp IS NOT NULL)'],
  ]
  for (const [action, timestamp, condition] of transitions) {
    const change = db.prepare(`UPDATE loans SET ${timestamp} = ?
      WHERE id = ? AND tool = ? AND returned IS NULL AND canceled IS NULL AND ${condition}`)
    api.post('/tools/:tool/' + action, (req, res) => {
      const result = change.run(
        clock(),
        req.body.loan ?? null,
        req.params.tool,
        ...(action === 'pickup' ? [clock()] : []),
      )
      if (!result.changes) reject(409, 'This action is no longer available for this loan. Check its status.')
      state(req, res)
    })
  }
  api.use((req, res) => res.status(404).json({ error: 'Page not found.' }))
  api.use((error, req, res, next) => {
    if (error.status === 413) return res.status(413).json({ error: 'Please choose a smaller photo.' })
    if (error.status && error.status < 500) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Could not update the library. Try again.' })
  })
  return { api, db }
}
