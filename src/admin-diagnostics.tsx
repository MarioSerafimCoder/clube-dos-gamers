import { api, useQuery } from "./api";
import { ErrorBox, Loading } from "./ui";

type Diagnostics = {
  measured: { progressionPending: number; progressionFailed: number; pushPending: number; pushDevices: number; imageBytes: number };
  migration: string | null;
  configured: { igdb: boolean; push: boolean };
  unavailable: string[];
  progressionFailed: { member: string; attempts: number; updated: number }[];
};
export function AdminDiagnostics() {
  const query = useQuery<Diagnostics>("/admin/diagnostics");
  if (query.loading && !query.data) return <Loading />;
  if (!query.data || query.error) return <ErrorBox error={query.error} retry={query.retry} />;
  const { measured, migration, configured, unavailable } = query.data;
  return <section className="card">
    <h2>Diagnóstico técnico</h2>
    <p className="muted">Valores medidos ao abrir esta seção. Atualize a página para consultar novamente.</p>
    <p>Aplicação: em funcionamento · IGDB: {configured.igdb ? "configurada" : "indisponível"} · Push: {configured.push ? "configurado" : "indisponível"}</p>
    <p>Migrations: {migration ?? "informação indisponível"}</p>
    <p>Progressão pendente: {measured.progressionPending} · Falhas persistentes: {measured.progressionFailed}</p>
    <p>Push pendente: {measured.pushPending} · Dispositivos inscritos: {measured.pushDevices}</p>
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
