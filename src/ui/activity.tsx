import {useEffect,useState} from 'react';
import {api} from '../api';
import {useI18n} from '../i18n';
import {AsciiScene} from './ascii/AsciiScene';
import {Heatmap,Sparkline} from './ascii/primitives';
type Stats={totalSeconds:number;sessions:number;heatmap:number[][];weekly:number[];maxWeek:number};
// Локальная статистика времени игры из базы (play_sessions), только реальными данными.
export function ActivityStats({running,scene}:{running:boolean;scene?:string|null}){
 const {t}=useI18n();
 const dow=[t('Пн','Mo'),t('Вт','Tu'),t('Ср','We'),t('Чт','Th'),t('Пт','Fr'),t('Сб','Sa'),t('Вс','Su')];
 const [stats,setStats]=useState<Stats|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{void api<Stats>('playtime_stats',{id:null}).then(setStats).catch(()=>setFailed(true))},[running]);
 if(failed||!stats)return null;
 if(!stats.sessions){
  return <section className="home-stats empty" aria-label={t('Активность','Activity')}>
   <div className="home-stats-head">
    <div><h3>{t('Активность','Activity')}</h3><p className="muted">{t('Пока нет данных. Запустите игру, и здесь появится ваша статистика.','No sessions yet. Launch Minecraft to see your play activity here.')}</p></div>
    <span className="home-stats-badge" aria-hidden="true"><AsciiScene scene={scene||'pine-snow'} cols={18} rows={4} cell={6}/></span>
   </div>
  </section>;
 }
 return <section className="home-stats" aria-label={t('Активность','Activity')}>
  <div className="home-stats-head">
   <div><h3>{t('Активность','Activity')} <span className="count">{stats.sessions}</span></h3><p className="muted">{t(`Всего в игре: ${Math.floor(stats.totalSeconds/3600)} ч ${Math.floor(stats.totalSeconds/60)%60} мин`,`Total playtime: ${Math.floor(stats.totalSeconds/3600)}h ${Math.floor(stats.totalSeconds/60)%60}m`)}</p></div>
  </div>
  <div className="stats-visuals">
   <Heatmap matrix={stats.heatmap} labels={dow} legend={t('меньше · ░ ▒ ▓ █ · больше','less · ░ ▒ ▓ █ · more')} reveal/>
   <Sparkline values={stats.weekly} label={t('Суммарное время по неделям','Weekly playtime totals')}/>
  </div>
 </section>;
}
