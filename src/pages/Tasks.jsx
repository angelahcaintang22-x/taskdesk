import { useEffect, useState } from 'react';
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

const STATUS_LABEL = {
  pending: 'Pending',
  in_progress: 'In Progress',
  done: 'Done',
  cancelled: 'Cancelled',
};

export default function Tasks() {
  const [tasks, setTasks] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState('');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }

  async function loadTasks() {
    setLoading(true);
    let query = supabase
      .from('tasks')
      .select('*, departments(name), categories(name)')
      .order('created_at', { ascending: false });

    if (search.trim()) query = query.ilike('title', `%${search.trim()}%`);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (priorityFilter !== 'all') query = query.eq('priority', priorityFilter);
    if (deptFilter !== 'all') query = query.eq('department_id', Number(deptFilter));

    const { data, error } = await query;
    if (error) setError(error.message);
    else { setTasks(data); setError(''); }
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
  }, [search, statusFilter, priorityFilter, deptFilter]);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function openAdd() {
    setEditingId(null);
    setForm(EMPTY);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(task) {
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
    setFormError('');
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY);
    setFormError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    if (!form.title.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (form.title.trim().length > 100) {
      setFormError('Title must be 100 characters or less.');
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

    setSaving(false);
    if (result.error) {
      setFormError(result.error.message);
      return;
    }
    showToast(editingId ? 'Task updated successfully.' : 'Task added successfully.');
    closeModal();
    loadTasks();
  }

  async function confirmDelete() {
    const { error } = await supabase.from('tasks').delete().eq('id', deleteTarget.id);
    if (error) setError(error.message);
    else showToast('Task deleted.');
    setDeleteTarget(null);
    loadTasks();
  }

  const today = new Date().toISOString().slice(0, 10);
  const isLate = (t) =>
    t.status !== 'done' && t.status !== 'cancelled' && t.due_date && t.due_date < today;

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">Tasks</h2>
          <p className="page-sub">Manage all school office tasks in one place.</p>
        </div>
        <button onClick={openAdd}>+ New Task</button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="toolbar">
        <input
          className="tb-search"
          placeholder="🔍 Search by title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="done">Done</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="all">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="all">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      <div className="panel" style={{ marginTop: 14 }}>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Task</th>
                <th>Department</th>
                <th>Category</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan="7">Loading...</td></tr>}
              {!loading && tasks.length === 0 && (
                <tr><td colSpan="7" className="empty">No tasks found.</td></tr>
              )}
              {!loading && tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div className="t-title">{t.title}</div>
                    {t.description && <div className="t-desc">{t.description}</div>}
                  </td>
                  <td>{t.departments?.name ?? '—'}</td>
                  <td>{t.categories?.name ?? '—'}</td>
                  <td className={isLate(t) ? 'due-late' : ''}>{t.due_date ?? '—'}</td>
                  <td><span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</s