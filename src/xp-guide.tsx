import { date, useQuery } from "./api";
import { ErrorBox, Loading, Modal } from "./ui";
import { profileFrameMilestones } from "../shared/progression";

type Guide = {
  rules: { kind: string; title: string; base: number; scope: string; quota: string; cap: number; effective: number }[];
  today: { quota: string; count: number; xp: number }[];
  history: { title: string; earned: number; xp: number }[];
};

export default function XpGuide({ level, close }: { level: number; close: () => void }) {
  const query = useQuery<Guide>("/progression/xp");
  return <Modal title="Como ganhar XP?" className="xp-guide" close={close} swipeToClose>
    <p>O XP diminui até 50% nas ações cotidianas e 15% nas relevantes. Conquistas novas valem 25, 50, 100, 200 ou 350 XP pela raridade. A cota diária vira à meia-noite de Fortaleza.</p>
    <ErrorBox error={query.error} retry={query.retry} />{query.loading && <Loading />}
    {query.data && <>
      <h3>Recompensas no seu nível</h3>
      {query.data.rules.map((rule) => <div className="list-row" key={rule.kind}>
        <span>{rule.title}</span><span>{rule.effective} XP ({rule.base} base) · {rule.scope === "daily" ? `${query.data!.today.find((entry) => entry.quota === rule.quota)?.count ?? 0}/${rule.cap} hoje` : rule.scope === "cycle" ? `até ${rule.cap} por ciclo` : "uma vez por registro"}</span>
      </div>)}
      <div className="list-row"><span>Desbloquear conquista</span><span>25–350 XP · uma vez por conquista</span></div>
      <p>Texto e foto usam a mesma cota. Votações sobre decisões do clube rendem XP. Jogadores e ouvintes recebem XP pela presença. A administração valida as contribuições. O Final Score rende XP na publicação, com as cinco notas concluídas. Quando o progresso já rendeu XP pessoal, o ciclo concede apenas a diferença.</p>
      <h3>Histórico recente</h3>
      {query.data.history.map((reward, index) => <div className="list-row" key={index}><span>{reward.title} · {date(reward.earned)}</span><strong>{reward.xp>0?"+":""}{reward.xp} XP</strong></div>)}
    </>}
    <h3>Próximas molduras</h3>
    {profileFrameMilestones
      .filter((item) => item.level > level).map((item) => <div className="list-row" key={item.level}>
        <span>Nível {item.level} · {item.name}</span>
        {"color" in item && <span aria-hidden="true" className="xp-frame-preview" style={{ borderColor: item.color }} />}
      </div>)}
  </Modal>;
}
