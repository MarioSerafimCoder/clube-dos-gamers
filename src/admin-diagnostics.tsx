import { api, useQuery } from "./api";
import { ErrorBox, Loading } from "./ui";
import { collectibleDailyLimit } from "../shared/collectibles";

type Diagnostics = {
  measured: { progressionPending: number; progressionFailed: number; pushPending: number; pushDevices: number; imageBytes: number; administrators: number; albumUsed: number };
  migration: string | null;
  configured: { igdb: boolean; push: boolean };
  unavailable: string[];
  quota?: { lobby: boolean; album: boolean; reason: string; checked: number | null; until: number | null; albumUntil: number | null };
  integrations?: Record<"recovery" | "catalog" | "youtube", { reason: string; until: number | null }>;
  progressionFailed: { member: string; attempts: number; updated: number }[];
};
const formatDate = (value: number | null) => value ? new Date(value).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" }) : "Indisponível";
const diagnosticLabels: Record<string, string> = {
  verified: "Franquia atestada", baseline_verified: "Franquia atestada pelo painel e métricas",
  album_usage_verified: "Apenas álbum autorizado", limiter_missing: "Limitador ausente", bindings_missing: "Configuração ausente",
  invalid_proof: "Prova indisponível", quota_reserve_exceeded: "Margem de consumo insuficiente",
  workers_free_plan_not_proven: "Plano gratuito sem comprovação",
  proof_expired_or_invalid: "Prova vencida ou inválida",
  local_attestation: "Atestação de ambiente local",
  recovery_bindings_missing: "Configuração de envio ausente",
  recovery_free_quota_unverified: "Franquia sem comprovação", recovery_budget_unverified: "Orçamento não verificado",
  catalog_free_quota_unverified: "Franquia sem comprovação", youtube_free_quota_unverified: "Franquia sem comprovação",
  youtube_key_missing: "Configuração ausente", youtube_budget_unverified: "Orçamento não verificado",
};
export function AdminDiagnostics() {
  const query = useQuery<Diagnostics>("/admin/diagnostics");
  if (query.loading && !query.data) return <Loading />;
  if (!query.data || query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const { measured, migration, configured, unavailable, quota, integrations } = query.data;
  return <section className="card">
    <h2>Diagnóstico técnico</h2>
    <p className="muted">Valores medidos ao abrir esta seção. Atualize a página para consultar novamente.</p>
    <p>Aplicação: em funcionamento · IGDB: {configured.igdb ? "configurada" : "indisponível"} · Push: {configured.push ? "configurado" : "indisponível"}</p>
    <p>Migrations: {migration ?? "informação indisponível"}</p>
    <p>Progressão pendente: {measured.progressionPending} · Falhas persistentes: {measured.progressionFailed}</p>
    <p>Push pendente: {measured.pushPending} · Dispositivos inscritos: {measured.pushDevices}</p>
    {measured.pushDevices === 0 && <p className="muted">Nenhum dispositivo inscrito. Confirme os avisos pelo canal habitual.</p>}
    <p>Administradores efetivos: {measured.administrators}</p>
    {measured.administrators === 1 && <p className="muted">Confirme acesso e aparelho de contingência antes do encontro.</p>}
    {quota && <section>
      <h3>Disponibilidade no encontro</h3>
      <p>Player Lobby: {quota.lobby ? "Automático" : "Atualização manual"} · Álbum: {quota.album && measured.albumUsed < collectibleDailyLimit ? "Disponível" : "Indisponível"}</p>
      <p>{diagnosticLabels[quota.reason] ?? quota.reason}</p>
      <p className="muted">Última verificação: {formatDate(quota.checked)} · Lobby até {formatDate(quota.until)} · Álbum até {formatDate(quota.albumUntil)} (Fortaleza)</p>
      <p>Álbum: {measured.albumUsed}/{collectibleDailyLimit} unidades do dia UTC.</p>
    </section>}
    {integrations && <section>
      <h3>Integrações</h3>
      {(["recovery", "catalog", "youtube"] as const).map(key => <p key={key}>
        {{ recovery: "Recuperação por e-mail", catalog: "Enriquecimento do catálogo", youtube: "Busca de vídeo" }[key]} · {diagnosticLabels[integrations[key].reason] ?? integrations[key].reason} · validade {formatDate(integrations[key].until)}
      </p>)}
      <p className="muted">A disponibilidade efetiva depende dos contadores e do provedor em cada chamada.</p>
    </section>}
    <p>Imagens armazenadas: {(measured.imageBytes / 1048576).toFixed(2)} MiB</p>
    {!!query.data.progressionFailed.length && <div>
      <h3>Operações de progressão com falha</h3>
      {query.data.progressionFailed.map((job) => <div className="list-row row between" key={job.member}>
        <span>{job.member.slice(0, 8)}… · {job.attempts} tentativas · {new Date(job.updated * 1000).toLocaleString("pt-BR")}</span>
        <button className="secondary" onClick={async () => {
          await api("/admin/progression-queue/" + encodeURIComponent(job.member) + "/retry", "POST", {});
          query.retry();
        }}>Tentar novamente</button>
      </div>)}
    </div>}
    <p className="muted">Sem medição: {unavailable.join(", ")}.</p>
  </section>;
}
