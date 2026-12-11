import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import {
  Archive, Bold, CalendarClock, ChevronDown, Download, Folder, Grid2X2,
  Italic, LayoutList, Link2, Menu, Moon, MoreHorizontal, Pin, Plus,
  Search, Settings, Share2, Sparkles, Sun, Trash2, Undo2, X
} from 'lucide-react'
import DOMPurify from 'dompurify'
import { apiRequest, authenticate, getAccessToken } from './services/api'
import { createNotesSocket, emitWithAck } from './services/notesSocket'
import './App.css'

const seedNotes = [
  { id: 'n1', title: 'Project Aurora kickoff', folder: 'Work', tags: ['meeting', 'priority'], color: 'blue', isPinned: true, isArchived: false, isDeleted: false, updatedAt: '2026-12-11T08:20:00Z', reminderAt: '2026-12-12T10:00:00Z', content: '<h2>Launch checklist</h2><p>Align on the north star, confirm owners, and leave room for the unexpected.</p><ul><li><strong>Product:</strong> Narrow the first release</li><li><strong>Design:</strong> Prototype the empty state</li><li><strong>Engineering:</strong> Validate sync assumptions</li></ul>' },
  { id: 'n2', title: 'Reading: creative systems', folder: 'Research', tags: ['design', 'books'], color: 'yellow', isPinned: false, isArchived: false, isDeleted: false, updatedAt: '2026-12-10T15:30:00Z', content: '<h2>Notes from “Ways of Seeing”</h2><p>Context changes interpretation. Build systems that preserve provenance and invite a second look.</p><blockquote>Meaning is created by the relationship, not the object alone.</blockquote>' },
  { id: 'n3', title: 'Autumn market list', folder: 'Personal', tags: ['shopping'], color: 'green', isPinned: false, isArchived: false, isDeleted: false, updatedAt: '2026-12-09T09:10:00Z', content: '<h2>Saturday market</h2><p>Oat milk, sourdough, pears, rosemary, coffee, and flowers.</p>' },
  { id: 'n4', title: 'Interview questions', folder: 'Work', tags: ['career'], color: 'pink', isPinned: true, isArchived: false, isDeleted: false, updatedAt: '2026-12-08T12:45:00Z', content: '<h2>Conversation guide</h2><ul><li>Tell me about work that changed how you think.</li><li>How do you respond when priorities shift?</li><li>What has never been the obvious solution?</li></ul>' },
]

function useStoredNotes() {
  const [notes, setNotes] = useState(() => JSON.parse(localStorage.getItem('noteflow-notes') || 'null') || seedNotes)
  useEffect(() => localStorage.setItem('noteflow-notes', JSON.stringify(notes)), [notes])
  return [notes, setNotes]
}

function Logo({ compact = false }) {
  return <div className="logo"><span className="logo-mark">N</span>{!compact && <span>NoteFlow</span>}</div>
}

function Landing() {
  return <main className="landing">
    <nav className="landing-nav"><Logo /><div><Link className="nav-link" to="/login">Sign in</Link><Link className="primary small" to="/register">Start writing</Link></div></nav>
    <section className="hero-shell">
      <div className="hero-copy">
        <p className="kicker">A quieter place for good ideas</p>
        <h1>Thoughts have<br />a place to <em>settle.</em></h1>
        <p className="hero-lede">Capture meeting notes, research, plans, and passing ideas in one calm, intelligent workspace.</p>
        <div className="hero-actions"><Link className="primary" to="/register">Create a free account</Link><Link className="text-link" to="/dashboard">View demo <span>→</span></Link></div>
      </div>
      <div className="hero-art" aria-label="NoteFlow workspace preview">
        <div className="paper-back"></div>
        <div className="paper-main">
          <div className="paper-head"><span className="mini-logo"></span><span className="paper-date">DECEMBER 11</span></div>
          <p className="paper-kicker">WEEKLY FOCUS</p>
          <h2>Make room for<br />the essential.</h2>
          <div className="paper-rule"></div>
          <div className="paper-check"><span>✓</span><p>Review launch notes</p></div>
          <div className="paper-check"><span>✓</span><p>Share the draft</p></div>
          <div className="paper-check"><span></span><p>Choose the next chapter</p></div>
        </div>
      </div>
    </section>
  </main>
}

function AuthPage({ mode }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (mode === 'register' && form.name.trim().length < 2) return setError('Enter your name.')
    if (!form.email.includes('@') || form.password.length < 8) return setError('Use a valid email and 8-character password.')
    setSaving(true)
    setError('')
    try {
      const user = await authenticate(mode, mode === 'register' ? form : { email: form.email, password: form.password })
      localStorage.setItem('noteflow-user', JSON.stringify(user))
      navigate('/dashboard')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }
  return <main className="auth-page">
    <Link to="/" className="auth-logo"><Logo /></Link>
    <form className="auth-card" onSubmit={submit}>
      <p className="kicker">{mode === 'login' ? 'Welcome back' : 'Begin your workspace'}</p>
      <h1>{mode === 'login' ? 'Sign in to NoteFlow' : 'Create your account'}</h1>
      {mode === 'register' && <label>Full name<input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Alex Morgan" /></label>}
      <label>Email address<input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="you@example.com" /></label>
      <label>Password<input type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} placeholder="At least 8 characters" /></label>
      {error && <p className="form-error">{error}</p>}
      <button className="primary auth-submit" type="submit" disabled={saving}>{saving ? 'Signing in…' : mode === 'login' ? 'Sign in' : 'Create account'} <span>→</span></button>
      <p className="auth-switch">{mode === 'login' ? 'New to NoteFlow?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create account' : 'Sign in'}</Link></p>
    </form>
  </main>
}

function fromServerNote(note, folders = []) {
  const folderId = note.folderId?._id || note.folderId || null
  return {
    ...note,
    id: String(note._id),
    folderId: folderId ? String(folderId) : '',
    folder: folders.find(folder => folder._id === String(folderId))?.name || 'Personal',
    tags: note.tags || [],
    content: typeof note.content === 'string' ? note.content : '',
    updatedAt: note.updatedAt || new Date().toISOString(),
    isPinned: Boolean(note.isPinned),
    isArchived: Boolean(note.isArchived),
    isDeleted: Boolean(note.isDeleted),
  }
}

function Sidebar({ section, setSection, onClose }) {
  const folders = [
    ['Work', '8'], ['Personal', '5'], ['Research', '3'], ['Ideas', '6']
  ]
  return <aside className="sidebar" aria-label="Workspace navigation">
    <div className="sidebar-top"><Logo /><button className="icon-btn mobile-close" onClick={onClose} aria-label="Close menu"><X size={18}/></button></div>
    <nav className="side-nav">
      <button className={section === 'All notes' ? 'active' : ''} onClick={() => {setSection('All notes'); onClose()}}><span className="nav-icon">⌂</span>All notes <b>22</b></button>
      <button className={section === 'Pinned' ? 'active' : ''} onClick={() => {setSection('Pinned'); onClose()}}><Pin size={16}/>Pinned <b>2</b></button>
      <button className={section === 'Archive' ? 'active' : ''} onClick={() => {setSection('Archive'); onClose()}}><Archive size={16}/>Archive</button>
      <button className={section === 'Trash' ? 'active' : ''} onClick={() => {setSection('Trash'); onClose()}}><Trash2 size={16}/>Trash</button>
    </nav>
    <div className="folders-head"><span>Folders</span><button aria-label="Add folder"><Plus size={15}/></button></div>
    <nav className="folder-nav">
      {folders.map(([name, count]) => <button key={name} className={section === name ? 'active' : ''} onClick={() => {setSection(name); onClose()}}><span className={`folder-dot ${name.toLowerCase()}`}></span>{name}<b>{count}</b></button>)}
    </nav>
    <Link className="sidebar-settings" to="/settings"><Settings size={17}/>Settings</Link>
  </aside>
}

function NoteCard({ note, view, onOpen }) {
  const text = note.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  return <article className={`note-card ${view} color-${note.color}`} onClick={onOpen}>
    <div className="note-card-top">
      <div className="note-tags">{note.tags.slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</div>
      {note.isPinned ? <Pin size={15} fill="currentColor"/> : <button className="ghost-icon" aria-label="Note options"><MoreHorizontal size={18}/></button>}
    </div>
    <h3>{note.title}</h3>
    <p>{text || 'A blank page, ready for an idea.'}</p>
    <div className="note-card-foot">
      <span>{note.folder || 'Unsorted'}</span>
      <time>{new Date(note.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time>
    </div>
  </article>
}

function Dashboard() {
  const [notes, setNotes] = useStoredNotes()
  const [folders, setFolders] = useState([])
  const [section, setSection] = useState('All notes')
  const [query, setQuery] = useState('')
  const [view, setView] = useState('grid')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [theme, setTheme] = useState(localStorage.getItem('noteflow-theme') || 'light')
  const [loadError, setLoadError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!localStorage.getItem('noteflow-user')) return
    let active = true
    async function loadWorkspace() {
      try {
        const [notesResult, folderResult] = await Promise.all([
          apiRequest('/notes?limit=100'),
          apiRequest('/folders'),
        ])
        if (!active) return
        setFolders(folderResult)
        setNotes(notesResult.items.map(note => fromServerNote(note, folderResult)))
      } catch (error) {
        if (active) setLoadError(error.message)
      }
    }
    loadWorkspace()
    return () => { active = false }
  }, [setNotes])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('noteflow-theme', theme)
  }, [theme])

  const visible = useMemo(() => {
    let list = notes.filter(note => !note.isDeleted)
    if (section === 'Pinned') list = list.filter(note => note.isPinned)
    else if (section === 'Archive') list = list.filter(note => note.isArchived)
    else if (section === 'Trash') list = notes.filter(note => note.isDeleted)
    else if (!['All notes'].includes(section)) list = list.filter(note => note.folder === section)
    if (query.trim()) {
      const term = query.toLowerCase()
      list = list.filter(note => `${note.title} ${note.content} ${note.tags.join(' ')}`.toLowerCase().includes(term))
    }
    return list
  }, [notes, section, query])

  const createNote = async () => {
    if (localStorage.getItem('noteflow-user')) {
      try {
        const folder = folders.find(item => item.name === section)
        const created = await apiRequest('/notes', {
          method: 'POST',
          body: { title: 'Untitled note', folderId: folder?._id || null, content: '', tags: [] },
        })
        const newNote = fromServerNote(created, folders)
        setNotes(current => [newNote, ...current])
        navigate(`/note/${newNote.id}`)
      } catch (error) {
        setLoadError(error.message)
      }
      return
    }
    const note = { id: `n${Date.now()}`, title: 'Untitled note', folder: section !== 'All notes' && section !== 'Pinned' && section !== 'Archive' && section !== 'Trash' ? section : 'Personal', tags: [], color: 'cream', isPinned: false, isArchived: false, isDeleted: false, updatedAt: new Date().toISOString(), content: '' }
    setNotes([note, ...notes])
    navigate(`/note/${note.id}`)
  }

  return <div className={`app-shell theme-${theme}`}>
    {sidebarOpen && <button className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />}
    <div className={sidebarOpen ? 'sidebar-wrap open' : 'sidebar-wrap'}><Sidebar section={section} setSection={setSection} onClose={() => setSidebarOpen(false)} /></div>
    <main className="workspace">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20}/></button>
        <div className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notes, tags, or folders" /><kbd>⌘ K</kbd></div>
        <div className="top-actions">
          <button className="icon-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label="Toggle theme">{theme === 'light' ? <Moon size={18}/> : <Sun size={18}/>}</button>
          <div className="avatar">AM</div>
        </div>
      </header>
      <section className="dashboard">
        <div className="dashboard-head">
          <div><p className="kicker">Thursday, December 11</p><h1>{section}</h1></div>
          <button className="primary new-note" onClick={createNote}><Plus size={17}/>New note</button>
        </div>
        {loadError && <p className="form-error" role="alert">{loadError}</p>}
        <div className="stats-row">
          <div><span>Total notes</span><strong>{notes.filter(n => !n.isDeleted).length}</strong><small>Across 4 folders</small></div>
          <div><span>Created this week</span><strong>{notes.length}</strong><small>+3 from last week</small></div>
          <div><span>Most used tag</span><strong>meeting</strong><small>Used in 6 notes</small></div>
        </div>
        <div className="notes-toolbar">
          <button className="filter-btn">Recent <ChevronDown size={14}/></button>
          <div className="view-toggle">
            <button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')} aria-label="Grid view"><Grid2X2 size={16}/></button>
            <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label="List view"><LayoutList size={16}/></button>
          </div>
        </div>
        {visible.length ? <div className={`notes-list ${view}`}>{visible.map(note => <NoteCard key={note.id} note={note} view={view} onOpen={() => navigate(`/note/${note.id}`)} />)}</div>
          : <div className="empty-state"><div>✦</div><h2>No notes found</h2><p>Try another search or create a new note.</p><button className="primary" onClick={createNote}>Create a note</button></div>}
      </section>
    </main>
  </div>
}

function Editor() {
  const { id } = useParams()
  const [notes, setNotes] = useStoredNotes()
  const [folders, setFolders] = useState([])
  const navigate = useNavigate()
  const signedIn = Boolean(localStorage.getItem('noteflow-user'))
  const existing = notes.find(note => note.id === id)
  const [note, setNote] = useState(() => existing || { id, title: 'Untitled note', folder: 'Personal', tags: [], color: 'cream', content: '', isPinned: false, isArchived: false, isDeleted: false, updatedAt: new Date().toISOString() })
  const [saveState, setSaveState] = useState(signedIn ? 'Connecting' : 'Saved')
  const [loadingNote, setLoadingNote] = useState(signedIn)
  const [summary, setSummary] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const socketRef = useRef(null)
  const joinedRef = useRef(false)
  const dirtyRef = useRef(false)
  const revisionRef = useRef(0)
  const folderRef = useRef([])
  const noteRef = useRef(note)

  useEffect(() => { noteRef.current = note }, [note])

  const applyRemoteNote = useCallback((serverNote) => {
    const updated = fromServerNote(serverNote, folderRef.current)
    setNote(updated)
    noteRef.current = updated
    setNotes(current => current.map(item => item.id === id ? updated : item))
  }, [id, setNotes])

  useEffect(() => {
    if (!signedIn) return
    let active = true
    let socket

    async function connectToNote() {
      try {
        const [token, folderList, serverNote] = await Promise.all([
          getAccessToken(),
          apiRequest('/folders'),
          apiRequest(`/notes/${id}`),
        ])
        if (!active) return
        folderRef.current = folderList
        setFolders(folderList)
        if (!dirtyRef.current) applyRemoteNote(serverNote)
        setLoadingNote(false)

        socket = await createNotesSocket(token)
        socketRef.current = socket
        socket.on('connect', async () => {
          try {
            const joined = await emitWithAck(socket, 'note:join', { noteId: id })
            joinedRef.current = true
            if (!dirtyRef.current) applyRemoteNote(joined.data.note)
            else setNote(current => ({ ...current, __v: joined.data.note.__v }))
            setSaveState(dirtyRef.current ? 'Saving' : 'Live')
          } catch (error) {
            setSaveState(error.message)
          }
        })
        socket.on('note:updated', response => {
          if (dirtyRef.current) {
            setSaveState('Conflict — draft kept locally')
            return
          }
          applyRemoteNote(response.data.note)
          setSaveState('Updated in another session')
        })
        socket.on('disconnect', () => {
          joinedRef.current = false
          setSaveState('Reconnecting')
        })
        socket.on('connect_error', error => setSaveState(error.message))
        socket.connect()
      } catch (error) {
        if (active) {
          setLoadingNote(false)
          setSaveState(error.message)
        }
      }
    }

    connectToNote()
    return () => {
      active = false
      joinedRef.current = false
      socket?.disconnect()
      socketRef.current = null
    }
  }, [applyRemoteNote, id, setNotes, signedIn])

  useEffect(() => {
    if (!dirtyRef.current) return
    const timer = setTimeout(async () => {
      const currentNote = noteRef.current
      const revision = revisionRef.current
      setNotes(current => {
        const updated = { ...currentNote, updatedAt: new Date().toISOString() }
        return current.some(item => item.id === id) ? current.map(item => item.id === id ? updated : item) : [updated, ...current]
      })
      if (!signedIn) {
        dirtyRef.current = false
        setSaveState('Saved')
        return
      }
      if (!joinedRef.current || !socketRef.current?.connected) {
        setSaveState('Waiting for live connection')
        return
      }
      try {
        const response = await emitWithAck(socketRef.current, 'note:update', {
          noteId: id,
          expectedVersion: currentNote.__v || 0,
          title: currentNote.title,
          content: currentNote.content,
          tags: currentNote.tags,
          color: currentNote.color,
          isPinned: currentNote.isPinned,
          isArchived: currentNote.isArchived,
          folderId: currentNote.folderId || null,
          reminderAt: currentNote.reminderAt || null,
        })
        const saved = fromServerNote(response.data.note, folderRef.current)
        setNotes(current => current.map(item => item.id === id ? saved : item))
        if (revisionRef.current === revision) {
          dirtyRef.current = false
          setNote(saved)
          setSaveState('Saved · live')
        } else {
          setNote(current => ({ ...current, __v: saved.__v }))
          setSaveState('Saving')
        }
      } catch (error) {
        setSaveState(error.code === 'VERSION_CONFLICT' ? 'Conflict — draft kept locally' : error.message)
      }
    }, 1000)
    return () => clearTimeout(timer)
  }, [note, id, setNotes, signedIn])

  const updateNote = (change) => {
    dirtyRef.current = true
    revisionRef.current += 1
    setSaveState('Saving')
    setNote(current => ({ ...current, ...change }))
  }
  const updateContent = (event) => {
    updateNote({ content: DOMPurify.sanitize(event.currentTarget.innerHTML) })
  }
  const summarize = () => {
    const text = note.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    setSummary(text ? '• Key decision and next step captured\n• Important context preserved for the team\n• One action to review this week' : 'Add at least a few words before summarizing.')
  }
  const share = () => setShareUrl(`${window.location.origin}/shared/${note.id}`)
  const exportMarkdown = () => {
    const text = `# ${note.title}\n\n${note.content.replace(/<[^>]*>/g, '')}`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${note.title || 'note'}.md`
    link.click()
    URL.revokeObjectURL(url)
  }

  const format = (command) => {
    document.execCommand(command)
  }

  return <main className="editor-shell">
    <header className="editor-topbar">
      <button className="icon-btn" onClick={() => navigate('/dashboard')} aria-label="Back to dashboard"><Undo2 size={18}/></button>
      <Logo />
      <div className="save-status"><span className={saveState.startsWith('Saved') || saveState.startsWith('Live') ? 'saved-dot' : 'saving-dot'}></span>{saveState}</div>
      <div className="editor-actions">
        <button className="icon-btn" onClick={() => updateNote({ isPinned: !note.isPinned })} aria-label="Pin note"><Pin size={17} fill={note.isPinned ? 'currentColor' : 'none'}/></button>
        <button className="icon-btn" onClick={share} aria-label="Share note"><Share2 size={17}/></button>
        <button className="icon-btn" onClick={exportMarkdown} aria-label="Export note"><Download size={17}/></button>
        <button className="icon-btn" aria-label="More options"><MoreHorizontal size={18}/></button>
      </div>
    </header>
    <div className="editor-layout">
      <article className="editor-paper">
        <input className="title-input" value={note.title} disabled={loadingNote} onChange={e => updateNote({ title: e.target.value })} placeholder="Untitled note" aria-label="Note title" />
        <div className="format-toolbar" role="toolbar" aria-label="Text formatting">
          <button onMouseDown={e => {e.preventDefault(); format('bold')}} aria-label="Bold"><Bold size={16}/></button>
          <button onMouseDown={e => {e.preventDefault(); format('italic')}} aria-label="Italic"><Italic size={16}/></button>
          <span></span>
          <button onMouseDown={e => {e.preventEvent?.(); e.preventDefault(); format('formatBlock')}} aria-label="Heading">H<sub>2</sub></button>
          <button onMouseDown={e => {e.preventDefault(); format('insertUnorderedList')}} aria-label="Bulleted list">•≡</button>
          <button onMouseDown={e => {e.preventDefault(); format('insertOrderedList')}} aria-label="Numbered list">1≡</button>
          <button onMouseDown={e => {e.preventDefault(); format('formatBlock')}} aria-label="Quote">“ ”</button>
        </div>
        <div className="content-editor" contentEditable={!loadingNote} suppressContentEditableWarning onInput={updateContent} dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(note.content)}} aria-label="Note content" />
      </article>
      <aside className="editor-panel">
        <div className="panel-block">
          <label>Folder</label>
          <div className="select-shell"><Folder size={15}/><select value={signedIn ? note.folderId || '' : note.folder} onChange={e => {
            if (!signedIn) updateNote({ folder: e.target.value })
            else {
              const folder = folders.find(item => item._id === e.target.value)
              updateNote({ folderId: folder?._id || '', folder: folder?.name || 'Personal' })
            }
          }}><option value={signedIn ? '' : 'Personal'}>{signedIn ? 'Unfiled' : 'Personal'}</option>
            {signedIn ? folders.map(folder => <option key={folder._id} value={folder._id}>{folder.name}</option>) : <><option>Work</option><option>Research</option><option>Ideas</option></>}
          </select></div>
        </div>
        <div className="panel-block">
          <label>Tags</label>
          <div className="tag-editor">{note.tags.map(tag => <span key={tag}>{tag}<button onClick={() => updateNote({ tags: note.tags.filter(t => t !== tag) })}>×</button></span>)}</div>
          <button className="add-tag" onClick={() => {if (!note.tags.includes('new-tag')) updateNote({ tags: [...note.tags, 'new-tag'] })}}>+ Add tag</button>
        </div>
        <div className="panel-block">
          <label>Note color</label>
          <div className="color-picker">{['cream','blue','yellow','green','pink'].map(color => <button key={color} className={color + (note.color === color ? ' selected' : '')} onClick={() => updateNote({ color })} aria-label={`${color} note color`}/>)}</div>
        </div>
        <div className="panel-block">
          <label>Reminder</label>
          <div className="reminder"><CalendarClock size={16}/><input type="datetime-local" value={note.reminderAt ? note.reminderAt.slice(0,16) : ''} onChange={e => updateNote({ reminderAt: e.target.value ? new Date(e.target.value).toISOString() : null })}/></div>
        </div>
        <button className="summary-button" onClick={summarize}><Sparkles size={16}/>Summarize note</button>
        {summary && <div className="summary-result">{summary.split('\n').map((line, i) => <p key={i}>{line}</p>)}</div>}
        {shareUrl && <div className="share-result"><label>Share link</label><div><input readOnly value={shareUrl}/><button onClick={() => navigator.clipboard?.writeText(shareUrl)}><Link2 size={15}/></button></div></div>}
      </aside>
    </div>
  </main>
}

function SettingsPage() {
  const [theme, setTheme] = useState(localStorage.getItem('noteflow-theme') || 'light')
  const user = JSON.parse(localStorage.getItem('noteflow-user') || '{"name":"Alex Morgan","email":"alex@example.com"}')
  const saveTheme = (value) => { setTheme(value); localStorage.setItem('noteflow-theme', value); document.documentElement.dataset.theme = value }
  return <main className="settings-page">
    <div className="settings-nav"><Link to="/dashboard" className="icon-btn" aria-label="Back">←</Link><Logo /></div>
    <div className="settings-card">
      <p className="kicker">Workspace preferences</p><h1>Settings</h1>
      <section><h2>Profile</h2><label>Name<input defaultValue={user.name}/></label><label>Email<input defaultValue={user.email}/></label></section>
      <section><h2>Appearance</h2><div className="theme-options"><button className={theme === 'light' ? 'selected' : ''} onClick={() => saveTheme('light')}><Sun size={17}/>Light</button><button className={theme === 'dark' ? 'selected' : ''} onClick={() => saveTheme('dark')}><Moon size={17}/>Dark</button></div></section>
      <button className="primary" onClick={() => window.history.back()}>Save changes</button>
    </div>
  </main>
}

function SharedNote() {
  const { token } = useParams()
  const notes = JSON.parse(localStorage.getItem('noteflow-notes') || '[]')
  const note = notes.find(item => item.id === token) || seedNotes[0]
  return <main className="shared-page">
    <header><Logo /><span>Shared note</span></header>
    <article><p className="kicker">{note.folder} · {note.tags.join(' · ')}</p><h1>{note.title}</h1><div dangerouslySetInnerHTML={{__html: DOMPurify.sanitize(note.content)}} /></article>
  </main>
}

function App() {
  return <BrowserRouter>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/note/:id" element={<Editor />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/shared/:token" element={<SharedNote />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
}

export default App
