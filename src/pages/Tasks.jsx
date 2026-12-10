import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const EMPTY = {
  title: '',
  description: '',
  status: 'pending',
  priority: 'medium',
  due_date: '',
  department_id: '',
  category_id: '',
};

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadTasks() {
    setLoading(true);
    let query = supabase
      .from('tasks')
      .select('*, departments(name), categories(name)')
      .order('created_at', { ascending: false });

    if (search.trim()) query = query.ilike('title', `%${search.trim()}%`);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);

    const { data, error } = await query;
    if (error) setError(error.message);
    else setTasks(data);
    setLoading(false);
  }

  useEffect(() => {
    async function loadLists() {
      const { data: d } = await supabase.from('departments').select('id, name').order('name');
      const { data: c } = await supabase.from('categories').select('id, name').order('name');
      setDepartments(d ?? []);
      setCategories(c ?? []);
    }
    loadLists();
  }, []);

  useEffect(() => {
    loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }

    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      status: form.status,
      priority: form.priority,
      due_date: form.due_date || null,
      department_id: form.department_id ? Number(form.department_id) : null,
      category_id: form.category_id ? Number(form.category_id) : null,
    };

    let result;
    if (editingId) {
      result = await supabase.from('tasks').update(payload).eq('id', editingId);
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      result = await supabase.from('tasks').insert({ ...payload, created_by: user.id });
    }

    if (result.error) {
      setError(result.error.message);
    } else {
      setSuccess(editingId ? 'Task updated!' : 'Task added!');
      setForm(EMPTY);
      setEditingId(null);
      loadTasks();
    }
    setSaving(false);
  }

  function startEdit(task) {
    setEditingId(task.id);
    setForm({
      title: task.title,
      description: task.description ?? '',
      status: task.status,
      priority: task.priority,
      due_date: task.due_date ?? '',
      department_id: task.department_id ?? '',
      category_id: task.category_id ?? '',
    });
    setError('');
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY);
  }

  async function handleDelete(task) {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    const { error } = await supabase.from('tasks').delete().eq('id', task.id);
    if (error) setError(error.message);
    else {
      setSuccess('Task deleted.');
      loadTasks();
    }
  }

  const box = { border: '1px solid #ddd', borderRadius: 8, padding: 16, marginTop: 16 };
  const input = { width: '100%', padding: 8, boxSizing: 'border-box' };

  return (
    <div style={{ padding: 16, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Tasks</h2>
        <Link to="/dashboard">Back to Dashboard</Link>
      </div>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {success && <p style={{ color: 'green' }}>{success}</p>}

      <form onSubmit={handleSubmit} style={box}>
        <h3 style={{ marginTop: 0 }}>{editingId ? 'Edit Task' : 'Add Task'}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <input style={input} name="title" placeholder="Title *" value={form.title} onChange={handleChange} />
          <input style={input} type="date" name="due_date" value={form.due_date} onChange={handleChange} />
          <select style={input} name="status" value={form.status} onChange={handleChange}>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="done">Done</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select style={input} name="priority" value={form.priority} onChange={handleChange}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <select style={input} name="department_id" value={form.department_id} onChange={handleChange}>
            <option value="">Department (none)</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select style={input} name="category_id" value={form.category_id} onChange={handleChange}>
            <option value="">Category (none)</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <textarea
          style={{ ...input, marginTop: 12 }}
          name="description"
          placeholder="Description"
          rows={3}
          value={form.description}
          onChange={handleChange}
        />
        <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingId ? 'Update Task' : 'Add Task'}
          </button>
          {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
        </div>
      </form>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <input
          style={{ ...input, flex: 2, minWidth: 200 }}
          placeholder="Search by title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          style={{ ...input, flex: 1, minWidth: 150 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Done</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : tasks.length === 0 ? (
        <p>No tasks found.</p>
      ) : (
        tasks.map((t) => (
          <div key={t.id} style={box}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong>{t.title}</strong>
              <span>{t.status} | {t.priority}</span>
            </div>
            {t.description && <p style={{ margin: '8px 0' }}>{t.description}</p>}
            <small>
              {t.departments?.name ?? 'No department'} | {t.categories?.name ?? 'No category'}
              {t.due_date ? ` | Due: ${t.due_date}` : ''}
            </small>
            <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
              <button onClick={() => startEdit(t)}>Edit</button>
              <button onClick={() => handleDelete(t)}>Delete</button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}