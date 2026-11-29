import {useEffect,useState} from 'react';
import {api} from '../api';
import {AsciiScene} from './ascii/AsciiScene';
import {Heatmap,Sparkline} from './ascii/primitives';
type Stats={totalSeconds:number;sessions:number;heatmap:number[][];weekly:number[];maxWeek:number};
const DOW=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
// Локальная статистика времени игры из базы (play_sessions), только реальными данными.
export function ActivityStats({running,scene}:{running:boolean;scene?:string|null}){
 const [stats,setStats]=useState<Stats|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{void api<Stats>('playtime_stats',{id:null}).then(setStats).catch(()=>setFailed(true))},[running]);
 if(failed||!stats)return null;
 if(!stats.sessions){
  return <section className="home-stats empty ascii-empty" aria-label="Активность">
   <span className="ascii-empty-scene" aria-hidden="true"><AsciiScene scene={scene||'pine-snow'} cols={34} rows={9} cell={8}/></span>
   <h3>Активность</h3>
   <p className="muted">Пока нет данных. Запустите игру, и здесь появится ваша активность.</p>
  </section>;
 }
 return <section className="home-stats" aria-label="Активность">
  <h3>Активность <span className="count">{stats.sessions}</span></h3>
  <p className="muted">Всего в игре: {Math.floor(stats.totalSeconds/3600)} ч {Math.floor(stats.totalSeconds/60)%60} мин</p>
  <div className="stats-visuals">
   <Heatmap matrix={stats.heatmap} labels={DOW} legend="меньше · ░ ▒ ▓ █ · больше" reveal/>
   <Sparkline values={stats.weekly} label="Суммарное время по неделям"/>
  </div>
 </section>;
}
