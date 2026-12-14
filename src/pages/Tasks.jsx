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

  const [userId, setUserId] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [users, setUsers] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [assignTarget, setAssignTarget] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [savingAssign, setSavingAssign] = useState(false);
  const [assignError, setAssignError] = useState('');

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
      .select('*, departments(name), categories(name), task_assignees(user_id, profiles(full_name))')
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
    async function init() {
      const { data: d } = await supabase.from('departments').select('id, name').order('name');
      const { data: c } = await supabase.from('categories').select('id, name').order('name');
      setDepartments(d ?? []);
      setCategories(c ?? []);

      const { data: { user } } = await supabase.auth.getUser();
      setUserId(user.id);
      const { data: me } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      const admin = me?.role === 'admin';
      setIsAdmin(admin);

      if (admin) {
        const { data: u } = await supabase
          .from('profiles')
          .select('id, full_name, email')
          .order('full_name');
        setUsers(u ?? []);
      }
    }
    init();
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
      result = await supabase.from('tasks').insert({ ...payload, created_by: userId });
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

  function openAssign(task) {
    setAssignTarget(task);
    setSelectedIds(task.task_assignees.map((a) => a.user_id));
    setAssignError('');
  }

  function toggleUser(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function saveAssign() {
    const current = assignTarget.task_assignees.map((a) => a.user_id);
    const toAdd = selectedIds.filter((id) => !current.includes(id));
    const toRemove = current.filter((id) => !selectedIds.includes(id));

    setSavingAssign(true);
    setAssignError('');

    if (toRemove.length > 0) {
      const { error } = await supabase
        .from('task_assignees')
        .delete()
        .eq('task_id', assignTarget.id)
        .in('user_id', toRemove);
      if (error) {
        setAssignError(error.message);
        setSavingAssign(false);
        return;
      }
    }

    if (toAdd.length > 0) {
      const { error } = await supabase
        .from('task_assignees')
        .insert(toAdd.map((uid) => ({ task_id: assignTarget.id, user_id: uid })));
      if (error) {
        setAssignError(error.message);
        setSavingAssign(false);
        return;
      }
    }

    setSavingAssign(false);
    setAssignTarget(null);
    showToast('Assignees updated.');
    loadTasks();
  }

  const today = new Date().toISOString().slice(0, 10);
  const isLate = (t) =>
    t.status !== 'done' && t.status !== 'cancelled' && t.due_date && t.due_date < today;
  const canManage = (t) => isAdmin || t.created_by === userId;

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
                <th>Assigned To</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan="8">Loading...</td></tr>}
              {!loading && tasks.length === 0 && (
                <tr><td colSpan="8" className="empty">No tasks found.</td></tr>
              )}
              {!loading && tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div className="t-title">{t.title}</div>
                    {t.description && <div className="t-desc">{t.description}</div>}
                  </td>
                  <td>{t.departments?.name ?? '—'}</td>
                  <td>{t.categories?.name ?? '—'}</td>
                  <td>
                    {t.task_assignees?.length ? (
                      <div className="chips">
                        {t.task_assignees.map((a) => (
                          <span className="chip" key={a.user_id}>
                            {a.profiles?.full_name ?? 'User'}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">Unassigned</span>
                    )}
                  </td>
                  <td className={isLate(t) ? 'due-late' : ''}>{t.due_date ?? '—'}</td>
                  <td><span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</span></td>
                  <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                  <td>
                    <div className="actions">
                      {isAdmin && (
                        <button className="btn-sm" onClick={() => openAssign(t)}>Assign</button>
                      )}
                      {canManage(t) && (
                        <>
                          <button className="btn-sm btn-ghost" onClick={() => openEdit(t)}>Edit</button>
                          <button className="btn-sm btn-danger" onClick={() => setDeleteTarget(t)}>Delete</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && <div className="count-note">Showing {tasks.length} task(s)</div>}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{editingId ? 'Edit Task' : 'New Task'}</h3>
            {formError && <p className="error-text">{formError}</p>}
            <form onSubmit={handleSubmit}>
              <label>Title *</label>
              <input name="title" value={form.title} onChange={handleChange} placeholder="e.g. Print grade reports" />

              <label>Description</label>
              <textarea name="description" rows={3} value={form.description} onChange={handleChange} />

              <div className="form-grid">
                <div>
                  <label>Status</label>
                  <select name="status" value={form.status} onChange={handleChange}>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label>Priority</label>
                  <select name="priority" value={form.priority} onChange={handleChange}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label>Department</label>
                  <select name="department_id" value={form.department_id} onChange={handleChange}>
                    <option value="">None</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label>Category</label>
                  <select name="category_id" value={form.category_id} onChange={handleChange}>
                    <option value="">None</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <label>Due Date</label>
              <input type="date" name="due_date" value={form.due_date} onChange={handleChange} />

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={closeModal}>Cancel</button>
                <button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : editingId ? 'Update Task' : 'Add Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assignTarget && (
        <div className="modal-backdrop" onClick={() => setAssignTarget(null)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <h3>Assign task</h3>
            <p className="muted" style={{ marginTop: 0 }}>{assignTarget.title}</p>
            {assignError && <p className="error-text">{assignError}</p>}
            <div className="assign-list">
              {users.map((u) => (
                <label className="check-row" key={u.id}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(u.id)}
                    onChange={() => toggleUser(u.id)}
                  />
                  <span>
                    <b>{u.full_name}</b>
                    <small>{u.email}</small>
                  </span>
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setAssignTarget(null)}>Cancel</button>
              <button onClick={saveAssign} disabled={savingAssign}>
                {savingAssign ? 'Saving...' : 'Save Assignees'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <h3>Delete task?</h3>
            <p>
              Are you sure you want to delete <b>{deleteTarget.title}</b>? This cannot be undone.
            </p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="btn-danger" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}