import { useEffect, useState } from 'react';
import { Users, Search, Phone, Mail, BadgeCheck, Printer, Eye, ChevronDown, UserPlus, EyeOff } from 'lucide-react';
import Modal from '../../components/common/Modal';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { navigate } from '../../components/hooks/useLocation';
import StaffIDCardPrint from '../../components/print/StaffIDCardPrint';
import { cache } from '../../utils/cache';

interface Teacher {
  id: string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  staff_id?: string;
  avatar_url?: string | null;
  department?: string;
  employment_type?: string;
  join_date?: string;
  is_active?: boolean;
  subject_count?: number;
  class_count?: number;
}

export default function Teachers() {
  const { profile } = useAuth();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [printTeachers, setPrintTeachers] = useState<Teacher[] | null>(null);
  const [academicYear, setAcademicYear] = useState('2025/2026');
  const [yearId, setYearId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 50;
  const canAdd = ['super_admin', 'admin', 'principal', 'head_teacher'].includes(profile?.role ?? '');
  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const emptyForm = { first_name: '', last_name: '', email: '', phone: '', password: '', role: 'teacher' };
  const [addForm, setAddForm] = useState(emptyForm);

  useEffect(() => { loadCurrentYear(); }, [profile]);
  useEffect(() => { loadTeachers(); }, [profile, currentPage, search, deptFilter]);

  async function loadCurrentYear() {
    if (!profile?.school_id) return;
    const { data } = await supabase.from('academic_years').select('id, name').eq('school_id', profile.school_id).eq('is_current', true).maybeSingle();
    if (data?.name) setAcademicYear(data.name);
    if (data?.id) setYearId(data.id);
  }

  async function loadTeachers() {
    if (!profile?.school_id) return;
    setLoading(true);
    
    // Get current year ID if not already loaded (for the queries below)
    let currentYearId = yearId;
    if (!currentYearId) {
      const { data } = await supabase.from('academic_years').select('id').eq('school_id', profile.school_id).eq('is_current', true).maybeSingle();
      currentYearId = data?.id || null;
    }

    try {
      const cacheKey = `teachers_p${currentPage}_s${pageSize}_d${deptFilter}_q${search}_${profile.school_id}`;
      const result = await cache.fetch(cacheKey, async () => {
        let query = supabase
          .from('profiles')
          .select('id, first_name, last_name, email, phone, staff_id, avatar_url, department, employment_type, join_date, is_active', { count: 'exact' })
          .eq('school_id', profile.school_id)
          .in('role', ['teacher', 'head_teacher', 'nur_prim_teacher'])
          .order('first_name');

        if (deptFilter) query = query.eq('department', deptFilter);
        if (search) {
          query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,staff_id.ilike.%${search}%,email.ilike.%${search}%`);
        }

        const from = (currentPage - 1) * pageSize;
        const to = from + pageSize - 1;
        const { data: teacherData, count, error: sError } = await query.range(from, to);
        if (sError) throw sError;

        if (!teacherData) return { data: [], count: 0 };

        const enriched = await Promise.all(teacherData.map(async (t) => {
          const [subRes, formRes, classesRes] = await Promise.all([
            supabase.from('subject_teacher_assignments').select('class_id').eq('teacher_id', t.id).eq('academic_year_id', currentYearId ?? ''),
            supabase.from('class_teachers').select('class_id').eq('teacher_id', t.id).eq('academic_year_id', currentYearId ?? ''),
            supabase.from('classes').select('id').eq('class_teacher_id', t.id).eq('academic_year_id', currentYearId ?? '')
          ]);
          
          const classIds = new Set([
            ...(subRes.data ?? []).map(d => d.class_id),
            ...(formRes.data ?? []).map(d => d.class_id),
            ...(classesRes.data ?? []).map(d => d.id)
          ].filter(Boolean));
          
          return { 
            ...t, 
            subject_count: (subRes.data ?? []).length, 
            class_count: classIds.size 
          };
        }));

        return { data: enriched, count: count || 0 };
      }, 3600000); // 1h

      setTeachers(result.data);
      setTotalCount(result.count);
    } catch (err) {
      console.error('Error loading teachers:', err);
    } finally {
      setLoading(false);
    }
  }

  const departments = [...new Set(teachers.map(t => t.department).filter(Boolean))];

  const filtered = teachers.filter(t => {
    const q = search.toLowerCase();
    const matchesSearch = !q || `${t.first_name} ${t.last_name}`.toLowerCase().includes(q) ||
      t.email?.toLowerCase().includes(q) || t.staff_id?.toLowerCase().includes(q) ||
      t.department?.toLowerCase().includes(q);
    const matchesDept = !deptFilter || t.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  async function handleAddTeacher() {
    if (!addForm.first_name.trim() || !addForm.last_name.trim()) { setAddError('First and last name are required.'); return; }
    if (!addForm.email.trim()) { setAddError('Email is required.'); return; }
    if (addForm.password.trim().length < 6) { setAddError('Set an initial password of at least 6 characters.'); return; }
    setAddSaving(true); setAddError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Authentication session not found. Please log out and log in again.');
      const { data, error } = await supabase.functions.invoke('create-user', {
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY },
        body: {
          email: addForm.email.trim(), first_name: addForm.first_name.trim(), last_name: addForm.last_name.trim(),
          role: addForm.role, phone: addForm.phone.trim() || '', password: addForm.password.trim(), school_id: profile?.school_id,
        },
      });
      if (error) throw error;
      if (!data?.user) throw new Error(data?.error || 'Failed to create teacher account');
      cache.invalidate('teachers_');
      setAddOpen(false); setAddForm(emptyForm);
      loadTeachers();
    } catch (err: any) {
      setAddError(err.message || 'Could not add teacher.');
    } finally {
      setAddSaving(false);
    }
  }

  function handlePrintAll() {
    setPrintTeachers(filtered);
  }

  function handlePrintOne(t: Teacher) {
    setPrintTeachers([t]);
  }

  function navigateToProfile(id: string) {
    navigate(`/teacher-profile?id=${id}`);
  }

  if (printTeachers) {
    return (
      <StaffIDCardPrint
        staff={printTeachers.map(t => ({ ...t, role: 'teacher' }))}
        academicYear={academicYear}
        onClose={() => setPrintTeachers(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-app-text">Teachers</h2>
          <p className="text-app-text-muted text-sm">{totalCount || teachers.length} teacher{(totalCount || teachers.length) !== 1 ? 's' : ''} on staff</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        {canAdd && (
          <button
            onClick={() => { setAddError(''); setAddOpen(true); }}
            className="flex items-center gap-2 bg-app-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <UserPlus className="w-4 h-4" /> Add Teacher
          </button>
        )}
        <button
          onClick={handlePrintAll}
          className="flex items-center gap-2 border border-app-border text-app-text-muted hover:bg-app-surface-alt px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <Printer className="w-4 h-4" /> Print ID Cards ({filtered.length})
        </button>
        </div>
      </div>

      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Add Teacher" size="lg">
        <div className="space-y-4">
          {addError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-3 py-2">{addError}</div>}
          <div className="grid grid-cols-2 gap-3">
            <input className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" placeholder="First name" value={addForm.first_name} onChange={e => setAddForm({ ...addForm, first_name: e.target.value })} />
            <input className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" placeholder="Last name" value={addForm.last_name} onChange={e => setAddForm({ ...addForm, last_name: e.target.value })} />
          </div>
          <input type="email" className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" placeholder="Email address" value={addForm.email} onChange={e => setAddForm({ ...addForm, email: e.target.value })} />
          <input className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" placeholder="Phone number" value={addForm.phone} onChange={e => setAddForm({ ...addForm, phone: e.target.value })} />
          <div className="relative">
            <input type={showPw ? 'text' : 'password'} className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" placeholder="Set initial password" value={addForm.password} onChange={e => setAddForm({ ...addForm, password: e.target.value })} />
            <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-app-text-muted">{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
          <select className="bg-app-surface text-app-text border border-app-border rounded-xl px-3 py-2.5 text-sm w-full" value={addForm.role} onChange={e => setAddForm({ ...addForm, role: e.target.value })}>
            <option value="teacher">Teacher</option>
            <option value="nur_prim_teacher">Nursery / Primary Teacher</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setAddOpen(false)} className="px-4 py-2.5 rounded-xl text-sm border border-app-border text-app-text-muted">Cancel</button>
            <button onClick={handleAddTeacher} disabled={addSaving} className="px-4 py-2.5 rounded-xl text-sm font-medium bg-app-primary text-white disabled:opacity-50">{addSaving ? 'Adding...' : 'Add Teacher'}</button>
          </div>
        </div>
      </Modal>

      <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-app-text-muted" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, staff ID, or email..."
            className="bg-app-surface text-app-text w-full pl-9 pr-4 py-2.5 border border-app-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-app-primary/30"
          />
        </div>
        {departments.length > 0 && (
          <div className="relative">
            <select
              value={deptFilter}
              onChange={e => setDeptFilter(e.target.value)}
              className="appearance-none border border-app-border rounded-xl px-3 py-2.5 pr-8 text-sm focus:outline-none bg-app-surface text-app-text"
            >
              <option value="">All Departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-app-text-muted pointer-events-none" />
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-center py-16 text-app-text-muted">Loading teachers...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm p-12 text-center">
          <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-app-text-muted" />
          </div>
          <p className="text-app-text-muted font-medium">{search || deptFilter ? 'No teachers match your filters' : 'No teachers found'}</p>
          <p className="text-app-text-muted text-sm mt-1">Teachers are managed through the Users section</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {teachers.map(t => (
            <TeacherCard
              key={t.id}
              teacher={t}
              onView={() => navigateToProfile(t.id)}
              onPrint={() => handlePrintOne(t)}
            />
          ))}
        </div>
      )}

      {/* Pagination UI */}
      {!loading && totalCount > pageSize && (
        <div className="flex items-center justify-between bg-app-surface px-4 py-3 rounded-2xl border border-app-border shadow-sm mt-6">
          <div className="text-sm text-app-text-muted">
            Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} teacher{totalCount !== 1 ? 's' : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-4 py-2 border border-app-border rounded-xl text-sm font-medium text-app-text-muted hover:bg-app-surface-alt disabled:opacity-50 transition-colors"
            >
              Previous
            </button>
            <div className="text-sm font-medium text-app-text-muted px-2">
              Page {currentPage} of {Math.ceil(totalCount / pageSize)}
            </div>
            <button
              onClick={() => setCurrentPage(p => Math.min(Math.ceil(totalCount / pageSize), p + 1))}
              disabled={currentPage === Math.ceil(totalCount / pageSize)}
              className="px-4 py-2 border border-app-border rounded-xl text-sm font-medium text-app-text-muted hover:bg-app-surface-alt disabled:opacity-50 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TeacherCard({ teacher: t, onView, onPrint }: { teacher: Teacher; onView: () => void; onPrint: () => void }) {
  const initials = `${t.first_name?.[0] ?? ''}${t.last_name?.[0] ?? ''}`.toUpperCase();

  return (
    <div className="bg-app-surface rounded-2xl border border-app-border shadow-sm overflow-hidden hover:shadow-md transition-shadow group">
      <div className="h-2 bg-gradient-to-r from-emerald-600 to-teal-500" />
      <div className="p-5">
        <div className="flex items-start gap-4">
          <div className="shrink-0">
            {t.avatar_url ? (
              <img src={t.avatar_url} alt={`${t.first_name} ${t.last_name}`} className="w-16 h-16 rounded-xl object-cover border-2 border-app-border" />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center border-2 border-app-border">
                <span className="text-xl font-bold text-emerald-700">{initials}</span>
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-app-text leading-snug">{t.first_name} {t.last_name}</h3>
                {t.staff_id && (
                  <div className="flex items-center gap-1 mt-0.5">
                    <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-xs font-mono text-app-text-muted">{t.staff_id}</span>
                  </div>
                )}
              </div>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${t.is_active !== false ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-app-text-muted'}`}>
                {t.is_active !== false ? 'Active' : 'Inactive'}
              </span>
            </div>
            {t.department && (
              <p className="text-xs text-app-text-muted mt-1 font-medium">{t.department}</p>
            )}
            {t.employment_type && (
              <p className="text-xs text-app-text-muted capitalize">{t.employment_type.replace('_', ' ')}</p>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          {t.email && (
            <div className="flex items-center gap-2 text-xs text-app-text-muted">
              <Mail className="w-3.5 h-3.5 text-app-text-muted shrink-0" />
              <span className="truncate">{t.email}</span>
            </div>
          )}
          {t.phone && (
            <div className="flex items-center gap-2 text-xs text-app-text-muted">
              <Phone className="w-3.5 h-3.5 text-app-text-muted shrink-0" />
              <span>{t.phone}</span>
            </div>
          )}
        </div>

        {(t.subject_count !== undefined || t.class_count !== undefined) && (
          <div className="mt-4 pt-4 border-t border-app-border flex items-center gap-4">
            <div className="text-center">
              <p className="text-lg font-bold text-app-text">{t.subject_count ?? 0}</p>
              <p className="text-xs text-app-text-muted">Subjects</p>
            </div>
            <div className="h-8 w-px bg-slate-100" />
            <div className="text-center">
              <p className="text-lg font-bold text-app-text">{t.class_count ?? 0}</p>
              <p className="text-xs text-app-text-muted">Classes</p>
            </div>
            {t.join_date && (
              <>
                <div className="h-8 w-px bg-slate-100" />
                <div className="text-center">
                  <p className="text-xs font-semibold text-app-text">{new Date(t.join_date).getFullYear()}</p>
                  <p className="text-xs text-app-text-muted">Joined</p>
                </div>
              </>
            )}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button
            onClick={onView}
            className="flex-1 flex items-center justify-center gap-1.5 text-sm text-app-text-muted border border-app-border hover:bg-app-surface-alt py-2 rounded-xl transition-colors font-medium"
          >
            <Eye className="w-4 h-4" /> View Profile
          </button>
          <button
            onClick={onPrint}
            className="flex items-center justify-center gap-1.5 text-sm text-app-text-muted border border-app-border hover:bg-app-surface-alt px-3 py-2 rounded-xl transition-colors"
            title="Print ID Card"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
