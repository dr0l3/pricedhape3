import { useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { useLibrary } from './context'

async function readPhoto(file: File) {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 960 / Math.max(image.width, image.height))
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}

export function AddTool() {
  const {
    library: { categories, images },
    busy,
    error,
    open,
    update,
    go,
  } = useLibrary()
  const [image, choose] = useState('toolbox')
  const [category, setCategory] = useState('')
  const options = images.filter((item) => item.category === category)
  const illustrations = options.length ? options : images
  const [photo, setPhoto] = useState('')
  const [loading, setLoading] = useState(false)
  const [fileError, setFileError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (
      await update(
        'tools',
        { ...fields, image, photo: image === 'photo' ? photo.split(',')[1] : undefined },
        'Tool added to the library',
      )
    ) {
      open(null)
      go('library')
    }
  }
  async function upload(file?: File) {
    if (!file) return
    setLoading(true)
    setFileError('')
    try {
      const result = await readPhoto(file)
      if (result.length > 900000) throw Error()
      setPhoto(result)
      choose('photo')
    } catch {
      setFileError('Couldn’t read this photo. Try a smaller JPEG or PNG.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <form className="dialog-body form" onSubmit={submit}>
      <h2 id="modal-heading">Add a tool</h2>
      <label>
        Tool name
        <input autoFocus required minLength={2} maxLength={60} name="name" placeholder="e.g. Socket set" />
      </label>
      <label>
        Category
        <select
          name="category"
          required
          value={category}
          onChange={(event) => {
            const next = event.target.value
            setCategory(next)
            if (image !== 'photo') choose(images.find((item) => item.category === next)?.image ?? 'toolbox')
          }}
        >
          <option disabled value="">
            Choose category
          </option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Pickup spot
        <input name="location" required maxLength={80} placeholder="e.g. Workshop, shelf B" />
      </label>
      <label>
        Description (optional)
        <textarea
          name="description"
          rows={2}
          maxLength={500}
          placeholder="Size, accessories or other details"
        />
      </label>
      <fieldset>
        <legend>Tool image</legend>
        <div className="picker" key={category}>
          {illustrations.map((item) => (
            <button
              key={item.image}
              type="button"
              aria-label={item.name}
              title={item.name}
              aria-pressed={item.image === image}
              onClick={() => {
                choose(item.image)
                setFileError('')
              }}
            >
              <img loading="lazy" src={'/tools/' + item.image + '.webp'} alt="" />
            </button>
          ))}
        </div>
        <label className="upload">
          {photo && image === 'photo' ? <img src={photo} alt="Uploaded tool" /> : <Camera size={18} />}
          {loading ? 'Preparing photo…' : photo && image === 'photo' ? 'Change photo' : 'Upload a photo'}
          <input
            type="file"
            accept="image/*"
            disabled={loading}
            onChange={(event) => {
              void upload(event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }}
          />
        </label>
      </fieldset>
      {(fileError || error) && (
        <p className="error" role="alert">
          {fileError || error}
        </p>
      )}
      <div className="dialog-actions">
        <button className="btn secondary" disabled={busy} type="button" onClick={() => open(null)}>
          Cancel
        </button>
        <button className="btn primary" disabled={busy || loading || !!fileError}>
          Add tool
        </button>
      </div>
    </form>
  )
}

export function Accounts({ mode }: { mode: 'register' | 'login' }) {
  const { update, open, go, error, busy } = useLibrary()
  const register = mode === 'register'
  async function session(payload: object) {
    if (await update('session', payload, register ? 'Account created' : 'Signed in')) {
      open(null)
      go('library')
    }
  }
  return (
    <form
      className="dialog-body form"
      onSubmit={(event) => {
        event.preventDefault()
        void session({ action: mode, ...Object.fromEntries(new FormData(event.currentTarget)) })
      }}
    >
      <h2 id="modal-heading">{register ? 'Create account' : 'Sign in'}</h2>
      <p>
        {register
          ? 'Set up the volunteer account for this library.'
          : 'Use your volunteer name and password.'}
      </p>
      <label>
        Volunteer name
        <input name="name" required minLength={2} maxLength={50} autoFocus autoComplete="username" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete={register ? 'new-password' : 'current-password'}
          placeholder="At least 8 characters"
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        {register ? 'Create account' : 'Sign in'}
      </button>
    </form>
  )
}
