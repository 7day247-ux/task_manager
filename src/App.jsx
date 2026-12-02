import React, { useState, useEffect } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import LockScreen from './components/LockScreen';
import ChangePasswordModal from './components/ChangePasswordModal';
import { getSession, signOut } from './utils/auth';
import Sidebar from './components/Sidebar';
import Toast from './components/Toast';
import TaskModal from './components/TaskModal';
import Dashboard from './pages/Dashboard';
import Tasks from './pages/Tasks';
import Calendar from './pages/Calendar';
import MeetingNotes from './pages/MeetingNotes';
import ProductDetail from './pages/ProductDetail';
import OutsourceDoc from './pages/OutsourceDoc';
import CompletedWork from './pages/CompletedWork';
import Reflection from './pages/Reflection';
import Gallery from './pages/Gallery';
import Commute from './pages/Commute';
import ErrorBoundary from './components/ErrorBoundary';
import { useAppData } from './hooks/useAppData';
import { printTasksHtml } from './utils/helpers';

const PATH_TO_PAGE = {
  '/':           'dashboard',
  '/tasks':      'tasks',
  '/calendar':   'calendar',
  '/meetings':   'meetings',
  '/completed':  'completed',
  '/gallery':    'gallery',
  '/reflection': 'reflection',
  '/commute':    'commute',
};
const PAGE_TO_PATH = {
  dashboard:  '/',
  tasks:      '/tasks',
  calendar:   '/calendar',
  meetings:   '/meetings',
  completed:  '/completed',
  gallery:    '/gallery',
  reflection: '/reflection',
  commute:    '/commute',
};

function AppInner() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const [authed, setAuthed] = useState(!!getSession());
  const [taskModal, setTaskModal]   = useState(null);
  const [taskFilter, setTaskFilter] = useState(null);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  const {
    tasks, meetings, mtItems, leaves, events, projects, images, imageComments, products, pEvents, orders, reloadImages,
    toast, showToast, hideToast,
    loadAll, reloadLeaves, reloadMeetings, reloadEvents,
  } = useAppData();

  useEffect(() => {
    if (authed) loadAll();
  }, [authed]);

  // 현재 URL에서 페이지 ID 계산
  const curPage = PATH_TO_PAGE[location.pathname]
    || (location.pathname.startsWith('/meetings/') ? 'meetings' : location.pathname.startsWith('/outsource/') ? 'tasks' : 'dashboard');

  function goPage(p) {
    setTaskFilter(null);
    navigate(PAGE_TO_PATH[p] || '/');
  }

  function goTaskFilter(f) {
    setTaskFilter(f);
    navigate('/tasks');
  }

  function openTask(id, cat) {
    if (id) {
      const t = tasks.find(x => x.id === id);
      if (t) setTaskModal({ task: t });
    } else {
      setTaskModal({ task: null, defaultCat: cat || 'pkg' });
    }
  }

  function handleSignOut() {
    if (!confirm('로그아웃할까요?')) return;
    signOut();
    setAuthed(false);
  }

  function printCurrent() {
    const area = document.getElementById('print-area');
    const html = printTasksHtml(tasks, curPage);
    area.innerHTML = html;
    area.style.display = 'block';
    setTimeout(() => { window.print(); area.style.display = 'none'; }, 150);
  }

  if (!authed) {
    return <LockScreen onUnlock={() => setAuthed(true)} />;
  }

  return (
    <div className="app" style={{ display: 'flex' }}>
      <Sidebar curPage={curPage} onNav={goPage} onPrint={printCurrent} onSignOut={handleSignOut} onChangePassword={() => setPwModalOpen(true)} />

      <div className="main show">
        <ErrorBoundary resetKey={location.pathname}>
        <Routes>
          <Route path="/" element={
            <Dashboard tasks={tasks} onGoTaskFilter={goTaskFilter} onSignOut={handleSignOut} onChangePassword={() => setPwModalOpen(true)} />
          } />
          <Route path="/tasks" element={
            <Tasks tasks={tasks} projects={projects} onReload={loadAll} showToast={showToast} onOpenTask={openTask} filterStatus={taskFilter} />
          } />
          <Route path="/calendar" element={
            <Calendar tasks={tasks} leaves={leaves} events={events} onReloadLeaves={reloadLeaves} onReloadEvents={reloadEvents} showToast={showToast} />
          } />
          <Route path="/meetings" element={
            <MeetingNotes meetings={meetings} mtItems={mtItems} tasks={tasks} products={products} pEvents={pEvents} projects={projects} onReload={reloadMeetings} showToast={showToast} />
          } />
          <Route path="/meetings/p/:id" element={
            <ProductDetail meetings={meetings} mtItems={mtItems} products={products} pEvents={pEvents} projects={projects} orders={orders} tasks={tasks} onOpenTask={openTask} onReload={reloadMeetings} showToast={showToast} />
          } />
          <Route path="/outsource/:id" element={
            <OutsourceDoc tasks={tasks} orders={orders} products={products} onOpenTask={openTask} showToast={showToast} hideToast={hideToast} />
          } />
          <Route path="/completed" element={
            <CompletedWork tasks={tasks} events={events} projects={projects} onOpenTask={openTask} />
          } />
          <Route path="/gallery" element={
            <Gallery images={images} comments={imageComments} projects={projects} tasks={tasks} onReload={reloadImages} showToast={showToast} />
          } />
          <Route path="/commute" element={
            <Commute showToast={showToast} />
          } />
          <Route path="/reflection" element={
            <Reflection showToast={showToast} />
          } />
          {/* 알 수 없는 경로는 대시보드로 */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
      </div>

      {taskModal !== null && (
        <TaskModal
          task={taskModal.task}
          defaultCat={taskModal.defaultCat}
          tasks={tasks}
          projects={projects}
          images={images}
          imageComments={imageComments}
          products={products}
          orders={orders}
          onOpenDoc={id => navigate('/outsource/' + id)}
          onReloadImages={reloadImages}
          onClose={() => setTaskModal(null)}
          onSaved={async () => { await loadAll(); }}
          showToast={showToast}
        />
      )}

      {pwModalOpen && <ChangePasswordModal onClose={() => setPwModalOpen(false)} showToast={showToast} />}

      <Toast {...toast} />
      <div id="print-area" style={{ display: 'none' }} />
    </div>
  );
}

export default function App() {
  return <AppInner />;
}
