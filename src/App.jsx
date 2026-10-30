import { useState, useEffect, useCallback } from "react";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/useAuth";
import { css } from "./styles/css";
import { SuporteScreen } from "./screens/shared/SuporteScreen";
import { SobreScreen } from "./screens/shared/SobreScreen";
import { PrivacidadeScreen } from "./screens/shared/PrivacidadeScreen";
import { ExcluirContaScreen } from "./screens/shared/ExcluirContaScreen";
import { AlterarSenhaScreen } from "./screens/shared/AlterarSenhaScreen";
import { NotificacoesScreen } from "./screens/shared/NotificacoesScreen";
import { TermosScreen } from "./screens/shared/TermosScreen";
import { SplashScreen } from "./screens/auth/SplashScreen";
import { EntradaScreen } from "./screens/auth/EntradaScreen";
import { LoginScreen } from "./screens/auth/LoginScreen";
import { EsqueciSenhaScreen } from "./screens/auth/EsqueciSenhaScreen";
import { AdminLoginScreen } from "./screens/admin/AdminLoginScreen";
import { AdminDashboard } from "./screens/admin/AdminDashboard";
import { AdminUsuarios } from "./screens/admin/AdminUsuarios";
import { AdminMotoristaTeste } from "./screens/admin/AdminMotoristaTeste";
import { AdminSeguradorasScreen } from "./screens/admin/AdminSeguradorasScreen";
import { AdminTrocarSenha } from "./screens/admin/AdminTrocarSenha";
import { AdminFretesProblemaScreen } from "./screens/admin/AdminFretesProblemaScreen";
import { AdminCancelamentosScreen } from "./screens/admin/AdminCancelamentosScreen";
import { AdminSosScreen } from "./screens/admin/AdminSosScreen";
import { AdminExclusoesContaScreen } from "./screens/admin/AdminExclusoesContaScreen";
import { ChatScreen } from "./screens/shared/ChatScreen";
import { AvaliarScreen } from "./screens/shared/AvaliarScreen";
import { OpcoesContratante } from "./screens/contratante/OpcoesContratante";
import { ContratanteHome } from "./screens/contratante/ContratanteHome";
import { BuscarMotoristasScreen } from "./screens/contratante/BuscarMotoristasScreen";
import { MeusFretes } from "./screens/contratante/MeusFretes";
import { DetalheFrete } from "./screens/contratante/DetalheFrete";
import { PropostasRecebidasScreen } from "./screens/contratante/PropostasRecebidasScreen";
import { FinancasContratante } from "./screens/contratante/FinancasContratante";
import { PagamentosScreen } from "./screens/contratante/PagamentosScreen";
import { AvaliacoesScreen } from "./screens/shared/AvaliacoesScreen";
import { PagamentoScreen } from "./screens/shared/PagamentoScreen";
import { DisponibilidadeScreen } from "./screens/motorista/DisponibilidadeScreen";
import { SeguroScreen } from "./screens/motorista/SeguroScreen";
import { LavagemVeiculoScreen } from "./screens/motorista/LavagemVeiculoScreen";
import { ConvitesScreen } from "./screens/motorista/ConvitesScreen";
import { AceitarFreteScreen } from "./screens/motorista/AceitarFreteScreen";
import { MinhasPropostasScreen } from "./screens/motorista/MinhasPropostasScreen";
import { MeusFretesMot } from "./screens/motorista/MeusFretesMot";
import { DadosPessoaisContratante } from "./screens/contratante/DadosPessoaisContratante";
import { DadosPessoaisMotorista } from "./screens/motorista/DadosPessoaisMotorista";
import { ExtratoFreteMotoristaScreen } from "./screens/motorista/ExtratoFreteMotoristaScreen";
import { PerfilContratante } from "./screens/contratante/PerfilContratante";
import { PerfilMotorista } from "./screens/motorista/PerfilMotorista";
import { DadosCaminhaoMotorista } from "./screens/motorista/DadosCaminhaoMotorista";
import { FinancasMotorista } from "./screens/motorista/FinancasMotorista";
import { MotoristaHome } from "./screens/motorista/MotoristaHome";
import { EmTransitoScreen } from "./screens/motorista/EmTransitoScreen";
import { CadastroScreen } from "./screens/auth/CadastroScreen";
import { SolicitarFreteScreen } from "./screens/contratante/SolicitarFreteScreen";
import { PainelCaminhoesScreen } from "./screens/contratante/PainelCaminhoesScreen";
import { SosButton } from "./components/SosButton";
import { AvisoGlobal } from "./components/AvisoGlobal";

// ─────────────────────────────────────────────
// ROUTER
// ─────────────────────────────────────────────
function Router() {
  const { user } = useAuth();
  const [screen, setScreen] = useState("splash");
  const [screenData, setScreenData] = useState(null);

  // Item 3/6 (31/08/2026, achado real do Mateus testando): o solicitante é o
  // único perfil com uma experiência pensada pra desktop (o Painel de
  // Caminhões, item 4) -- em vez de deixar isso só como item de menu, quem
  // abre a conta de um PC (tela larga o bastante pra não ser celular/tablet
  // de mão) já cai direto lá, tanto na entrada quanto em qualquer "voltar pra
  // home". Motorista e admin não mudam -- só o solicitante tem 2 landing
  // possíveis. Largura, não user-agent: mais robusto (funciona em qualquer
  // navegador/SO) e é exatamente o critério que já importa pra essa tela
  // (.screen-wide em styles/css.js).
  const LARGURA_MIN_DESKTOP = 1024;
  const ehTelaDesktop = () => typeof window !== "undefined" && window.innerWidth >= LARGURA_MIN_DESKTOP;
  const homeDoUsuario = useCallback((u) => {
    if (!u) return "entrada";
    if (u.tipo === "admin") return "admin-dashboard";
    if (u.tipo === "motorista") return "home-motorista";
    return ehTelaDesktop() ? "painel-caminhoes" : "home-contratante";
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      if (user) {
        setScreen(homeDoUsuario(user));
      } else {
        // ?admin=1 é a única forma de chegar na tela de login admin — não existe
        // link nenhum na interface, de propósito (não expor pra visitante comum).
        const params = new URLSearchParams(window.location.search);
        setScreen(params.get("admin") === "1" ? "login-admin" : "entrada");
      }
    });
  }, [user, homeDoUsuario]);

  const navigate = useCallback((to, data = null) => {
    // onNavigate(-1) não é um "voltar" de verdade (o router não guarda
    // histórico) -- é um atalho pra tela inicial. Sem usuário logado (ex:
    // uma tela alcançada durante o cadastro, antes do login) não existe
    // "home" nenhuma pra voltar -- manda pra entrada em vez de tentar
    // renderizar home-contratante sem contexto de usuário (era isso que
    // fazia telas como Termos "encerrarem" o cadastro ao voltar).
    if (to === -1) {
      setScreen(homeDoUsuario(user));
      return;
    }
    setScreenData(data); setScreen(to); window.scrollTo(0, 0);
  }, [user, homeDoUsuario]);

  const p = { onNavigate: navigate };

  const renderScreen = () => {
    switch (screen) {
      case "splash": return <SplashScreen {...p} />;
      case "entrada": return <EntradaScreen {...p} />;
      case "login": return <LoginScreen {...p} />;
      case "cadastro": return <CadastroScreen screenData={screenData} {...p} />;
      case "login-admin": return <AdminLoginScreen {...p} />;
      case "esqueci-senha": return <EsqueciSenhaScreen {...p} />;
      case "admin-dashboard": return <AdminDashboard {...p} />;
      case "admin-usuarios": return <AdminUsuarios {...p} />;
      case "admin-motorista-teste": return <AdminMotoristaTeste {...p} />;
      case "admin-seguradoras": return <AdminSeguradorasScreen {...p} />;
      case "admin-trocar-senha": return <AdminTrocarSenha {...p} />;
      case "admin-fretes-problema": return <AdminFretesProblemaScreen {...p} />;
      case "admin-cancelamentos": return <AdminCancelamentosScreen {...p} />;
      case "admin-sos": return <AdminSosScreen {...p} />;
      case "admin-exclusoes-conta": return <AdminExclusoesContaScreen {...p} />;
      case "home-contratante": return <ContratanteHome {...p} />;
      case "solicitar-frete": return <SolicitarFreteScreen screenData={screenData} {...p} />;
      case "painel-caminhoes": return <PainelCaminhoesScreen {...p} />;
      case "buscar-motoristas": return <BuscarMotoristasScreen {...p} />;
      case "meus-fretes": return <MeusFretes {...p} />;
      case "detalhe-frete": return <DetalheFrete frete={screenData} {...p} />;
      case "propostas-recebidas": return <PropostasRecebidasScreen frete={screenData} {...p} />;
      case "perfil": return <PerfilContratante {...p} />;
      case "dados-pessoais-contratante": return <DadosPessoaisContratante {...p} />;
      case "pagamentos": return <PagamentosScreen {...p} />;
      case "financas-contratante": return <FinancasContratante {...p} />;
      case "home-motorista": return <MotoristaHome {...p} />;
      case "aceitar-frete": return <AceitarFreteScreen frete={screenData} {...p} />;
      case "disponibilidade-motorista": return <DisponibilidadeScreen {...p} />;
      case "seguro-motorista": return <SeguroScreen {...p} />;
      case "lavagem-veiculo": return <LavagemVeiculoScreen {...p} />;
      case "convites-motorista": return <ConvitesScreen {...p} />;
      case "minhas-propostas": return <MinhasPropostasScreen {...p} />;
      case "meus-fretes-motorista": return <MeusFretesMot {...p} />;
      case "em-transito": return <EmTransitoScreen frete={screenData} {...p} />;
      case "perfil-motorista": return <PerfilMotorista {...p} />;
      case "dados-pessoais-motorista": return <DadosPessoaisMotorista {...p} />;
      case "dados-caminhao": return <DadosCaminhaoMotorista {...p} />;
      case "financas-motorista": return <FinancasMotorista {...p} />;
      case "extrato-frete-motorista": return <ExtratoFreteMotoristaScreen dados={screenData} {...p} />;
      case "chat": return <ChatScreen data={screenData} {...p} />;
      case "avaliar": return <AvaliarScreen data={screenData} {...p} />;
      case "opcoes-contratante": return <OpcoesContratante {...p} />;
      case "termos": return <TermosScreen {...p} />;
      case "pagamento": return <PagamentoScreen data={screenData} {...p} />;
      case "avaliacoes": return <AvaliacoesScreen {...p} />;
      case "suporte": return <SuporteScreen {...p} />;
      case "sobre": return <SobreScreen {...p} />;
      case "privacidade": return <PrivacidadeScreen {...p} />;
      case "excluir-conta": return <ExcluirContaScreen {...p} />;
      case "alterar-senha": return <AlterarSenhaScreen {...p} />;
      case "notificacoes": return <NotificacoesScreen {...p} />;
      default: return <SplashScreen {...p} />;
    }
  };

  return (
    <>
      <AvisoGlobal />
      {renderScreen()}
      {user?.tipo === "motorista" && <SosButton />}
    </>
  );
}

// ─────────────────────────────────────────────
// APP ROOT
// ─────────────────────────────────────────────
export default function App() {
  return (
    <>
      <style>{css}</style>
      <AuthProvider><Router /></AuthProvider>
    </>
  );
}