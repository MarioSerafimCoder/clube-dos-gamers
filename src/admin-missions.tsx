import { missionMetrics, type MissionMetric } from "../shared/missions";
import { api, date, invalidateQueries, useQuery } from "./api";
import { ActionForm, Empty, ErrorBox, Field, Loading, TextArea } from "./ui";

const metricLabels: Record<MissionMetric, string> = {
  played: "Jogos experimentados", finished: "Jogos finalizados", voted: "Votações respondidas",
  reviewed: "Resenhas", cycle: "Jogos de ciclo experimentados",
};

function seconds(value: FormDataEntryValue | null) {
  return Math.trunc(new Date(String(value)).getTime() / 1000);
}

export function AdminMissions() {
  const query = useQuery<{ id: number; title: string; description: string; metric: MissionMetric; target: number; starts: number; ends: number }[]>("/admin/missions");
  return <section className="card">
    <h2>Missões especiais</h2>
    <ActionForm label="Criar missão" submit={(data) => api("/admin/missions", "POST", {
      title: data.get("title"), description: data.get("description"), metric: data.get("metric"),
      target: Number(data.get("target")), starts: seconds(data.get("starts")), ends: seconds(data.get("ends")),
    })} done={() => invalidateQueries("/admin/missions", "/missions")}>
      <Field label="Nome da missão" name="title" maxLength={80} required />
      <TextArea label="Objetivo" name="description" required />
      <label>Critério
        <select name="metric">{missionMetrics.map((metric) => <option value={metric} key={metric}>{metricLabels[metric]}</option>)}</select>
      </label>
      <Field type="number" name="target" label="Quantidade" min={1} max={30} defaultValue={1} required />
      <Field type="datetime-local" name="starts" label="Início" required />
      <Field type="datetime-local" name="ends" label="Prazo" required />
    </ActionForm>
    <ErrorBox error={query.error} retry={query.retry} />
    {query.loading && <Loading />}
    {!query.loading && !query.data?.length && <Empty>Nenhuma missão especial criada.</Empty>}
    {query.data?.map((item) => <article key={item.id} className="journey-item">
      <h3>{item.title}</h3>
      <p>{item.description}</p>
      <small>{item.target} · {metricLabels[item.metric]} · {date(item.starts)} a {date(item.ends)}</small>
    </article>)}
  </section>;
}
