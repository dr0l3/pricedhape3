import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import { library } from '../server/api.mjs'

const startTime = Date.UTC(2026, 11, 15, 11, 20, 35)
const twoWeeks = 14 * 24 * 60 * 60 * 1000

async function setup(t, { demo = true, filename = ':memory:' } = {}) {
  let now = startTime
  const { api, db } = library({ filename, demo, clock: () => now })
  const server = express().use('/api', api).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    db.close()
  })

  function browser() {
    let cookie = ''
    return async (path = 'library', payload, expected = 200) => {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
        method: payload ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      const newCookie = response.headers.get('set-cookie')
      if (newCookie) cookie = newCookie.split(';')[0]
      if (expected !== null) assert.equal(response.status, expected, data.error)
      return { data, status: response.status }
    }
  }
  return {
    browser,
    setTime: (value) => {
      now = value
    },
  }
}

test('all 60 demo tools have unique illustrations and support the complete borrowing cycle', async (t) => {
  const { browser } = await setup(t)
  const alex = browser()
  const {
    data: { tools, categories, loans },
  } = await alex()
  assert.equal(tools.length, 60)
  assert.equal(new Set(tools.map((t) => t.name)).size, 60)
  assert.equal(new Set(tools.map((t) => t.image)).size, 60)
  // Close the sample entries first so the same test can exercise all 60 tools.
  for (const loan of loans.filter((l) => !l.returned)) {
    const owner = browser()
    const action = loan.pickedUp == null ? 'cancel' : 'return'
    await owner('tools/' + loan.tool + '/' + action, { member: 1, loan: loan.id })
  }
  for (const tool of tools) {
    assert.ok(categories.includes(tool.category))
    assert.ok(tool.description && tool.location)
    assert.ok(existsSync(new URL('../public/tools/' + tool.image + '.webp', import.meta.url)), tool.name)
    const path = 'tools/' + tool.id + '/'
    const { data } = await alex(path + 'borrow', { member: 1, borrower: 'Pat Green' })
    const loan = data.loans.find((l) => l.tool === tool.id && !l.returned && !l.canceled)
    await alex(path + 'pickup', { member: 1, loan: loan.id })
    await alex(path + 'return', { member: 1, loan: loan.id })
  }
})

test('simultaneous claims cannot double book the same tool', async (t) => {
  const { browser } = await setup(t)
  const alex = browser()
  const maya = browser()
  const attempts = await Promise.all([
    alex('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 }, null),
    maya('tools/1/borrow', { borrower: 'Maya Davis', member: 1 }, null),
  ])
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409])
  const active = (await alex()).data.loans.filter((l) => l.tool === 1 && !l.returned)
  assert.equal(active.length, 1)
  assert.equal(active[0].member, attempts[0].status === 200 ? 1 : 2)
  assert.deepEqual(
    active,
    (await maya()).data.loans.filter((l) => l.tool === 1 && !l.returned),
  )
})

test('starts immediately and requires a confirmed return, even after 14 days', async (t) => {
  const { browser, setTime } = await setup(t)
  const alex = browser()
  const maya = browser()
  const { data } = await alex('tools/1/borrow', {
    borrower: 'Alex Morgan',
    member: 1,
    borrowed: 0,
    due: 1,
    pickedUp: 1,
  })
  const loan = data.loans[0]
  assert.equal(loan.borrowed, startTime)
  assert.equal(loan.due, startTime + twoWeeks)
  assert.equal(loan.pickedUp, null)
  assert.equal(loan.pickupRequired, 1)
  assert.equal(loan.returned, null)
  await alex('tools/1/return', { member: 1, loan: loan.id }, 409)
  await maya('tools/1/pickup', { member: 2, loan: loan.id }, 409)
  await maya('tools/1/cancel', { member: 2, loan: loan.id }, 409)
  await alex('tools/2/pickup', { member: 1, loan: loan.id }, 409)
  setTime(startTime + 7200000)
  await alex('tools/1/pickup', { member: 1, loan: loan.id, pickedUp: 1, due: 1 })
  const pickedUp = (await maya()).data.loans.find((l) => l.id === loan.id)
  assert.equal(pickedUp.pickedUp, startTime + 7200000)
  assert.equal(pickedUp.due, loan.due)
  assert.equal(pickedUp.borrower, 'Alex Morgan')
  await alex('tools/1/cancel', { member: 1, loan: loan.id }, 409)
  await alex('tools/1/pickup', { member: 1, loan: loan.id }, 409)
  setTime(loan.due)
  await maya('tools/1/borrow', { borrower: 'Maya Davis', member: 1 }, 409)
  await maya('tools/1/return', { member: 2, loan: loan.id }, 409)
  setTime(loan.due + 50000)
  const returned = await alex('tools/1/return', { member: 1, loan: loan.id })
  assert.equal(returned.data.loans.find((l) => l.id === loan.id).returned, loan.due + 50000)
  assert.equal(returned.data.loans.find((l) => l.id === loan.id).pickedUp, pickedUp.pickedUp)
  await maya('tools/1/borrow', { borrower: 'Maya Davis', member: 1 })
  await alex('tools/1/return', { member: 1, loan: loan.id }, 409)
})

test('returning early allows reuse and an old request cannot close the next loan', async (t) => {
  const { browser, setTime } = await setup(t)
  const alex = browser()
  const first = (await alex('tools/4/borrow', { borrower: 'Alex Morgan', member: 1 })).data.loans[0]
  await alex('tools/4/pickup', { member: 1, loan: first.id })
  setTime(startTime + 1000)
  await alex('tools/4/return', { member: 1, loan: first.id })
  const next = (await alex('tools/4/borrow', { borrower: 'Alex Morgan', member: 1 })).data.loans[0]
  assert.notEqual(first.id, next.id)
  await alex('tools/4/pickup', { member: 1, loan: next.id })
  await alex('tools/4/return', { member: 1, loan: first.id }, 409)
  assert.equal((await alex()).data.loans[0].returned, null)
})

test('canceling an uncollected reservation releases the tool without recording a return', async (t) => {
  const { browser, setTime } = await setup(t)
  const alex = browser()
  const maya = browser()
  const claim = (await alex('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 })).data.loans[0]
  setTime(claim.due + 100)
  await maya('tools/1/borrow', { borrower: 'Maya Davis', member: 1 }, 409)
  const canceled = (await alex('tools/1/cancel', { member: 1, loan: claim.id })).data.loans[0]
  assert.equal(canceled.canceled, claim.due + 100)
  assert.equal(canceled.pickedUp, null)
  assert.equal(canceled.returned, null)
  await maya('tools/1/borrow', { borrower: 'Maya Davis', member: 1 })
  for (const action of ['cancel', 'pickup', 'return']) {
    await alex('tools/1/' + action, { member: 1, loan: claim.id }, 409)
  }
})

test('pickup and cancellation cannot both succeed on the same reservation', async (t) => {
  const { browser } = await setup(t)
  const alex = browser()
  const claim = (await alex('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 })).data.loans[0]
  const attempts = await Promise.all(
    ['pickup', 'cancel'].map((action) => alex('tools/1/' + action, { member: 1, loan: claim.id }, null)),
  )
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409])
  const row = (await alex()).data.loans[0]
  assert.notEqual(row.pickedUp == null, row.canceled == null)
})

test('only the volunteer can access borrower records or change loans', async (t) => {
  const { browser } = await setup(t, { demo: false })
  const user = browser()
  const guest = browser()
  const signup = { action: 'register', name: 'Taylor', password: 'trial-user-123' }
  const tool = { name: 'Drill', location: 'Garage A', image: 'drill', category: 'Power tools' }
  assert.equal((await user()).data.tools.length, 0)
  await guest('session', { action: 'demo', id: 1 }, 400)
  await user('tools', { ...tool, member: 1 }, 401)
  const {
    data: { member },
  } = await user('session', signup)
  assert.equal(member.name, signup.name)
  await guest('session', signup, 403)
  await user('tools', { ...tool, member: member.id, image: 'invalid' }, 400)
  await user('tools', { ...tool, member: member.id })
  await user('tools/1/saved', { member: member.id, saved: true })
  await user('tools/1/borrow', { borrower: 'Jane', member: member.id })
  await guest('tools/1/pickup', { member: member.id, loan: 1 }, 401)
  await guest('tools/1/return', { member: member.id, loan: 1 }, 401)
  const hidden = (await guest()).data
  assert.equal(hidden.tools[0].location, '')
  assert.equal(hidden.loans[0].borrower, '')
  assert.equal(hidden.borrowers, undefined)
  await guest('session', { ...signup, name: 'Jane' }, 403)
  await guest('session', { ...signup, name: 'Jane', action: 'login' }, 401)
  await user('tools/1/pickup', { member: member.id, loan: 1 })
  await user('session', { action: 'logout' })
  assert.equal((await user()).data.member, null)
  await user('session', { ...signup, action: 'login', password: 'different-password' }, 401)
  const login = await user('session', { ...signup, action: 'login' })
  assert.equal(login.data.tools[0].saved, 1)
  assert.equal(login.data.member.id, member.id)
  assert.equal(login.data.loans[0].borrower, 'Jane')
  assert.equal(login.data.loans[0].pickedUp, startTime)
  await user('tools/1/return', { member: member.id, loan: 1 })
  const direct = await user('tools/1/borrow', { member: member.id, borrower: 'Sam Jones', collected: true })
  assert.equal(direct.data.loans.find((l) => l.borrower === 'Sam Jones').pickedUp, startTime)
})

test('a separate connection can read an existing library without reseeding', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'toolshare-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const filename = join(dir, 'shared.sqlite')
  const alice = (await setup(t, { filename })).browser()
  const first = (await alice('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 })).data
  const second = (await setup(t, { filename })).browser()
  assert.deepEqual((await second()).data.loans, first.loans)
  await alice('tools/1/pickup', { member: 1, loan: first.loans[0].id })
  assert.equal((await second()).data.loans[0].pickedUp, startTime)
  await second('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 }, 409)
})

test('migrating v1 preserves old loans and deadlines without inventing pickup times', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'toolshare-upgrade-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const filename = join(dir, 'v1.sqlite')
  const old = new DatabaseSync(filename)
  old.exec(`
    CREATE TABLE loans(id INTEGER PRIMARY KEY, tool INTEGER, member INTEGER, borrowed INTEGER, due INTEGER, returned INTEGER);
    CREATE UNIQUE INDEX one_active_loan ON loans(tool) WHERE returned IS NULL;
    CREATE TABLE members(id INTEGER PRIMARY KEY, name TEXT, avatar INTEGER, seen INTEGER, password TEXT);
    CREATE TABLE tools(id INTEGER PRIMARY KEY, name TEXT, image TEXT, category TEXT, description TEXT, location TEXT);
    INSERT INTO members VALUES(1, 'Alex Morgan', 0, 0, NULL);
    INSERT INTO tools VALUES(1,'Cordless Drill','drill','Power tools','','Shelf A');
    INSERT INTO loans VALUES(1,1,1,100,200,150),(2,1,1,300,400,NULL);
    PRAGMA user_version=1;
  `)
  old.close()
  const alex = (await setup(t, { filename })).browser()
  const { loans } = (await alex()).data
  assert.equal((await alex()).data.tools.length, 60)
  assert.equal(loans.length, 2)
  assert.equal(loans[0].due, 400)
  assert.equal(loans[0].pickedUp, null)
  assert.equal(loans[0].pickupRequired, 0)
  assert.equal(loans[1].returned, 150)
  await alex('tools/1/return', { member: 1, loan: 2 })
  const next = (await alex('tools/1/borrow', { borrower: 'Alex Morgan', member: 1 })).data.loans[0]
  assert.equal(next.pickupRequired, 1)
  await alex('tools/1/return', { member: 1, loan: next.id }, 409)
})

test('custom dates survive pickup and can be edited only on open loans', async (t) => {
  const { browser, setTime } = await setup(t)
  const user = browser()
  const day = 86400000
  const claim = { member: 1, borrower: 'Mia Park', startAt: startTime - day, dueAt: startTime + 6 * day }
  await user('tools/1/borrow', { ...claim, dueAt: claim.startAt }, 400)
  await user('tools/1/borrow', { ...claim, startAt: startTime + day, collected: true }, 400)
  const row = (await user('tools/1/borrow', claim)).data.loans.find((l) => l.borrower === claim.borrower)
  assert.equal(row.borrowed, claim.startAt)
  assert.equal(row.due, claim.dueAt)
  assert.equal(row.pickedUp, null)
  const change = { member: 1, loan: row.id }
  await user('tools/1/pickup', change)
  setTime(startTime + day)
  const edit = { ...change, startAt: startTime - day, dueAt: startTime + 10 * day }
  const saved = (await user('tools/1/schedule', edit)).data.loans.find((l) => l.id === row.id)
  assert.equal(saved.due, edit.dueAt)
  assert.equal(saved.pickedUp, startTime)
  await user('tools/1/schedule', { ...edit, startAt: startTime + day }, 409)
  await user('tools/1/return', change)
  await user('tools/1/schedule', edit, 409)
})
