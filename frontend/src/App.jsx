import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import Registro from './pages/Registro';
import RecuperarSenha from './pages/RecuperarSenha';
import RedefinirSenha from './pages/RedefinirSenha';
import LoginInterno from './pages/LoginInterno';
import NaoEncontrado from './pages/NaoEncontrado';
import { rotaLogin } from './services/sessao';
import Dashboard from './pages/Dashboard';
import Propinas from './pages/Propinas';
import Pagamento from './pages/Pagamento';
import Historico from './pages/Historico';
import Perfil from './pages/Perfil';
import AdminDashboard from './pages/AdminDashboard';
import AdminPagamentos from './pages/AdminPagamentos';
import AdminPropinas from './pages/AdminPropinas';
import AdminEstudantes from './pages/AdminEstudantes';
import AdminFuncionarios from './pages/AdminFuncionarios';
import Carteira from './pages/Carteira';
import TesourariaPainel from './pages/TesourariaPainel';
import TesourariaMovimentos from './pages/TesourariaMovimentos';
import TesourariaCarteiras from './pages/TesourariaCarteiras';
import TesourariaRelatorios from './pages/TesourariaRelatorios';
import Layout from './components/Layout';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }
  
  return user ? children : <Navigate to={rotaLogin()} />;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }
  
  if (!user) return <Navigate to={rotaLogin()} />;
  if (user.tipo !== 'admin') return <Navigate to="/" />;
  
  return children;
}

function StudentRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }
  
  if (!user) return <Navigate to={rotaLogin()} />;
  if (user.tipo !== 'aluno') return <Navigate to="/" />;
  
  return children;
}

// Tesouraria: tesoureiro e administrador
function TesourariaRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  if (!user) return <Navigate to={rotaLogin()} />;
  if (!['tesoureiro', 'admin'].includes(user.tipo)) return <Navigate to="/" />;

  return children;
}

// Página inicial conforme o perfil
function Inicio() {
  const { user } = useAuth();
  if (user?.tipo === 'tesoureiro') return <Navigate to="/tesouraria" replace />;
  if (user?.tipo === 'admin') return <Navigate to="/admin" replace />;
  return <Dashboard />;
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <ToastContainer position="top-right" autoClose={3000} />
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* Login da tesouraria/admin: rota própria, sem ligações a partir do portal do estudante */}
          <Route path="/acesso-interno" element={<LoginInterno />} />
          <Route path="/registro" element={<Registro />} />
          <Route path="/recuperar-senha" element={<RecuperarSenha />} />
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          {/* Link do e-mail de activação (conta criada pelo administrador) */}
          <Route path="/activar-conta" element={<RedefinirSenha />} />
          <Route path="/" element={
            <PrivateRoute>
              <Layout />
            </PrivateRoute>
          }>
            <Route index element={<Inicio />} />
            <Route path="carteira" element={
              <StudentRoute>
                <Carteira />
              </StudentRoute>
            } />
            <Route path="propinas" element={
              <StudentRoute>
                <Propinas />
              </StudentRoute>
            } />
            <Route path="pagamento" element={
              <StudentRoute>
                <Pagamento />
              </StudentRoute>
            } />
            <Route path="pagamento/:id" element={
              <StudentRoute>
                <Pagamento />
              </StudentRoute>
            } />
            <Route path="historico" element={
              <StudentRoute>
                <Historico />
              </StudentRoute>
            } />
            <Route path="perfil" element={
              <StudentRoute>
                <Perfil />
              </StudentRoute>
            } />
            <Route path="admin" element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            } />
            <Route path="admin/pagamentos" element={
              <AdminRoute>
                <AdminPagamentos />
              </AdminRoute>
            } />
            <Route path="admin/propinas" element={
              <AdminRoute>
                <AdminPropinas />
              </AdminRoute>
            } />
            <Route path="admin/estudantes" element={
              <AdminRoute>
                <AdminEstudantes />
              </AdminRoute>
            } />
            <Route path="admin/funcionarios" element={
              <AdminRoute>
                <AdminFuncionarios />
              </AdminRoute>
            } />
            <Route path="tesouraria" element={
              <TesourariaRoute>
                <TesourariaPainel />
              </TesourariaRoute>
            } />
            <Route path="tesouraria/movimentos" element={
              <TesourariaRoute>
                <TesourariaMovimentos />
              </TesourariaRoute>
            } />
            <Route path="tesouraria/carteiras" element={
              <TesourariaRoute>
                <TesourariaCarteiras />
              </TesourariaRoute>
            } />
            <Route path="tesouraria/relatorios" element={
              <TesourariaRoute>
                <TesourariaRelatorios />
              </TesourariaRoute>
            } />
            </Route>

          {/* Qualquer endereço que não exista */}
          <Route path="*" element={<NaoEncontrado />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
