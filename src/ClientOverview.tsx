import {useEffect,useRef,useState} from 'react'
import {AthleteSchedulePanel,type AthleteScheduleWorkout} from './AthleteSchedulePanel'
import {CoachNotes} from './CoachNotes'
import {useConfirm} from './ConfirmDialog'
import {LiftFamilyCards} from './LiftFamilyCards'
import type {PowerliftSeries} from './PowerliftTrend'
import {bestSessionEstimatedOneRepMax} from './lib/estimated-1rm'
import {autoTrackedLift,canonicalizeLift,canonicalLiftFamily,competitionLift,liftFamily} from './lib/competition-lift'
import type {CoachAthleteActivityPageV1,CoachAthleteRecentWorkoutsV1,CoachAthleteMetricsV1,AthleteTrackingV1,CoachOverviewApi,PercentageProgrammingApi,Phase9ActivityApi,CoachRecentActivityItemV1} from './lib/coach-api'
import {localToday} from './lib/local-date'
import './client-overview.css'
type Api=Partial<CoachOverviewApi&PercentageProgrammingApi&Phase9ActivityApi>
type View='Overview'|'Schedule'|'History'|'Progress'|'Profile'
const shortDate=(date:string)=>new Date(date).toLocaleDateString(undefined,{month:'short',day:'numeric'})
const fullDate=(date:string)=>new Date(date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const utcDate=(date:string)=>new Date(date).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'})
// A logged exercise counts toward a main lift when it is the gym's competition exercise, or when its
// name is that competition lift (programs from the current builder log rows with no catalog link).
// A nickname counts as the lift it stands for (DL is Deadlift), as in the athlete app's Metrics series.
// Other lifts in the same family (High Bar Squat, Close Grip Bench...) are kept as separate variations.
// Versions without a barbell (dumbbell, machine, split squat...) show only when they are tracked.
export function powerliftSeries(metrics:CoachAthleteMetricsV1|null,tracking:AthleteTrackingV1|null):PowerliftSeries[]{
  type Exercise={exercise_id:string|null;name:string}
  const sessions=(metrics?.recent_sessions??[]).filter(session=>session.state==='completed'&&session.completed_at)
  const trackedKey=(name:string)=>canonicalizeLift(canonicalizeLift(name).replace(/\bdb\b/gi,'Dumbbell').replace(/\bbb\b/gi,'Barbell').replace(/\bkb\b/gi,'Kettlebell')).toLowerCase()
  const trackedIds=new Set(tracking?.effective.map(item=>item.exercise_id)),trackedNames=new Set(tracking?.effective.map(item=>trackedKey(item.name)))
  const shown=(item:Exercise)=>autoTrackedLift(item.name)||(item.exercise_id!==null&&trackedIds.has(item.exercise_id))||trackedNames.has(trackedKey(item.name))
  return (['squat','bench','deadlift'] as const).map(lift=>{
    const exercise=tracking?.system_required.find(item=>item.lift===lift)
    const isComp=(item:Exercise)=>{
      if(exercise&&item.exercise_id===exercise.exercise_id)return true
      if(item.exercise_id===null&&canonicalLiftFamily(item.name)!==lift)return false
      return competitionLift(item.name)===lift||competitionLift(canonicalizeLift(item.name))===lift
    }
    const pointsFor=(counts:(item:Exercise)=>boolean)=>sessions.flatMap(session=>{const value=bestSessionEstimatedOneRepMax(session.exercises.filter(counts).flatMap(item=>item.sets));return value===null?[]:[{date:session.completed_at!,estimated1rm:value}]})
    const variationName=(item:Exercise)=>{
      const family=item.exercise_id===null?canonicalLiftFamily(item.name):liftFamily(item.name)
      return !isComp(item)&&family===lift&&shown(item)?canonicalizeLift(item.name):null
    }
    const names=new Map<string,string>()
    for(const session of sessions)for(const item of session.exercises){
      const name=variationName(item)
      if(name&&!names.has(name.toLowerCase()))names.set(name.toLowerCase(),name)
    }
    const variations=[...names].map(([key,name])=>({name,points:pointsFor(item=>variationName(item)?.toLowerCase()===key)})).filter(variation=>variation.points.length>0).sort((a,b)=>a.name.localeCompare(b.name))
    return {lift,name:exercise?.name??(lift==='squat'?'Squat':lift==='bench'?'Bench press':'Deadlift'),points:pointsFor(isComp),variations}
  })
}
export function ClientOverview({api,gym,athlete,name,programName,onBack,onProfile,onActivity,onPlans,embedded=false,onDirtyChange,onConnectApp,onBuildCycle,onActiveProgram,programStatus}:{api:Api;gym:string;athlete:string;name:string;programName:string|null;onBack():void;onEditPlan():void;onProfile():void;onActivity(item:CoachRecentActivityItemV1):void;onPlans():void;embedded?:boolean;onConnectApp?():void;onBuildCycle?():void;onActiveProgram?():void;programStatus?:string;onDirtyChange?(dirty:boolean):void}){
  const [view,setView]=useState<View>('Overview'),[activity,setActivity]=useState<CoachAthleteActivityPageV1|null>(null),[recent,setRecent]=useState<CoachAthleteRecentWorkoutsV1|null>(null),[metrics,setMetrics]=useState<CoachAthleteMetricsV1|null>(null),[tracking,setTracking]=useState<AthleteTrackingV1|null>(null),[calendar,setCalendar]=useState<AthleteScheduleWorkout[]|null>(null),[error,setError]=useState(''),[recentError,setRecentError]=useState(''),[metricsError,setMetricsError]=useState(''),[scheduleError,setScheduleError]=useState(''),[loading,setLoading]=useState(false),[dirty,setDirty]=useState(false),[historyRetry,setHistoryRetry]=useState(0),[recentRetry,setRecentRetry]=useState(0),[metricsRetry,setMetricsRetry]=useState(0)
  const {confirm,confirmDialog}=useConfirm()
  const historyGeneration=useRef(0)
  useEffect(()=>{const generation=++historyGeneration.current;setActivity(null);setError('');setLoading(false)
    if(api.getCoachAthleteActivityPageV1)void api.getCoachAthleteActivityPageV1({gym,athlete,cursor:null,page_size:20}).then(value=>{if(generation===historyGeneration.current)setActivity(value)}).catch(()=>{if(generation===historyGeneration.current)setError('Workout history could not be loaded.')});else setError('Workout history is unavailable.')
    return()=>{historyGeneration.current++}
  },[api,gym,athlete,historyRetry])
  useEffect(()=>{let active=true;setRecent(null);setRecentError('')
    if(api.getCoachAthleteRecentWorkoutsV1)void api.getCoachAthleteRecentWorkoutsV1({gym,athlete}).then(value=>{if(active)setRecent(value)}).catch(()=>{if(active)setRecentError('Recent workouts could not be loaded.')});else setRecentError('Recent workouts are unavailable.')
    return()=>{active=false}
  },[api,gym,athlete,recentRetry])
  useEffect(()=>{let active=true;setMetrics(null);setTracking(null);setMetricsError('')
    if(api.getCoachAthleteMetricsV1&&api.getAthleteTrackingV1)void Promise.all([api.getCoachAthleteMetricsV1({target_gym:gym,target_athlete:athlete}),api.getAthleteTrackingV1({target_gym:gym,target_athlete:athlete})]).then(([m,t])=>{if(active){setMetrics(m);setTracking(t)}}).catch(()=>{if(active)setMetricsError('Strength trends could not be loaded.')});else setMetricsError('Strength trends are unavailable.')
    return()=>{active=false}
  },[api,gym,athlete,metricsRetry])
  useEffect(()=>{let active=true;setCalendar(null);setScheduleError('')
    if(api.getCoachAthleteCalendarV1)void api.getCoachAthleteCalendarV1({target_gym:gym,target_athlete:athlete}).then(value=>{if(active)setCalendar(value.workouts)}).catch(()=>{if(active)setScheduleError('Schedule summary unavailable.')});else setScheduleError('Schedule unavailable.')
    return()=>{active=false}
  },[api,gym,athlete])
  useEffect(()=>{onDirtyChange?.(dirty);return()=>onDirtyChange?.(false)},[dirty,onDirtyChange])
  useEffect(()=>{window.scrollTo(0,0)},[gym,athlete,view])
  const guard=async(action:()=>void)=>{
    if(dirty&&!(await confirm({
      title:'Discard unsaved notes?',
      body:"Your coach notes for this athlete aren't saved yet.",
      confirmLabel:'Discard notes',
      cancelLabel:'Keep editing',
      destructive:true,
    })))return
    action()
  }
  const more=async()=>{if(!api.getCoachAthleteActivityPageV1||!activity?.next_cursor||loading)return;const generation=historyGeneration.current;setLoading(true);try{const page=await api.getCoachAthleteActivityPageV1({gym,athlete,cursor:activity.next_cursor,page_size:20});if(generation!==historyGeneration.current)return;setActivity(current=>({...page,items:[...(current?.items??[]),...page.items.filter(item=>!current?.items.some(old=>old.activity_id===item.activity_id))]}));setError('')}catch{if(generation===historyGeneration.current)setError('More workouts could not be loaded. Try again.')}finally{if(generation===historyGeneration.current)setLoading(false)}}
  const localDate=localToday()
  const next=calendar?.filter(item=>item.scheduled_date&&item.scheduled_date>=localDate&&['not_started','in_progress'].includes(item.state)).sort((a,b)=>a.scheduled_date!.localeCompare(b.scheduled_date!))[0]
  const isHistory=view==='History'
  const latest=recent?.summary.last_session
  const rows=isHistory?activity?.items:recent?.items
  const workoutError=isHistory?error:recentError
  const workoutData=isHistory?activity:recent
  const caption=recent?`Completed and skipped · ${utcDate(recent.window_start)}–${utcDate(new Date(Date.parse(recent.window_end)-86400000).toISOString())} (UTC)`:'Completed and skipped · Last 7 days (UTC)'
  const workouts=<section className="hub-card hub-workouts"><header><h2>{isHistory?'Workout history':'Recent workouts'}</h2>{!isHistory&&<button className="hub-link" onClick={()=>setView('History')}>View history →</button>}</header>{!isHistory&&<dl className="hub-summary" aria-label="Workout summary"><div><dt>Completed</dt><dd>{recent?.summary.completed??'—'}<small>workouts</small></dd></div><div><dt>Skipped</dt><dd>{recent?.summary.skipped??'—'}<small>workouts</small></dd></div><div><dt>Next session</dt><dd><span className="hub-summary-title" title={next?.title}>{next?.title??(calendar?'None scheduled':'—')}</span><small>{next?.scheduled_date?shortDate(`${next.scheduled_date}T12:00:00`):scheduleError||' '}</small></dd></div><div><dt>Last performed</dt><dd>{latest?fullDate(latest.performed_at):recent?'No sessions':'—'}<small title={latest?.day_label}>{latest?`All time · ${latest.day_label}`:'All time'}</small></dd></div></dl>}<p className="hub-caption">{isHistory?'All programs · Most recently received first · Dates in UTC':caption} · Open a workout to compare actuals</p>{workoutError&&<p role="alert">{workoutError}<button className="button outline" onClick={()=>isHistory?setHistoryRetry(value=>value+1):setRecentRetry(value=>value+1)}>Retry</button></p>}{!workoutData&&!workoutError?<p role="status">Loading workouts…</p>:rows?.length?rows.map(item=>item.outcome==='reset'
    ? <div key={item.activity_id} className="hub-session hub-reset-row">
      <span><time dateTime={item.performed_at}>{fullDate(item.performed_at)}</time></span>
      <span><strong>{item.day_label}</strong><small>{item.program_name}</small></span>
      <span aria-hidden="true">↺</span>
    </div>
    : <button key={item.activity_id} className="hub-session" onClick={()=>guard(()=>onActivity(item))}><span><small>Performed</small><time dateTime={item.performed_at}>{isHistory?fullDate(item.performed_at):utcDate(item.performed_at)}</time>{isHistory&&<small>Received <time dateTime={item.recorded_at}>{fullDate(item.recorded_at)}</time></small>}</span><span><strong>{item.day_label}</strong><small>{item.program_name}</small></span><span data-outcome={item.outcome}>{item.outcome==='completed'?'Completed':'Skipped'}</span><span aria-hidden="true">→</span></button>):!workoutError&&<p className="hub-caption">No recorded workouts in this view yet.</p>}{isHistory&&activity?.has_more&&<button className="button outline" disabled={loading} onClick={()=>void more()}>{loading?'Loading…':'Load more workouts'}</button>}</section>
  const progress=<section className="hub-card hub-progress"><header><h2>Strength trend</h2>{view!=='Progress'&&<button className="hub-link" onClick={()=>setView('Progress')}>View progress →</button>}</header><p className="hub-caption">Estimated 1RM · Last 30 recorded sessions · lb</p>{metricsError?<p role="alert">{metricsError}<button className="button outline" onClick={()=>setMetricsRetry(value=>value+1)}>Retry</button></p>:!metrics?<p role="status">Loading strength trends…</p>:<LiftFamilyCards series={powerliftSeries(metrics,tracking)}/>}</section>
  const Container=embedded?'div':'main'
  return <Container className={`client-hub${embedded?' client-hub-embedded':''}`} >{confirmDialog}{!embedded&&<aside className="hub-sidebar"><div className="brand">UNRACK <small>COACH</small></div><button className="hub-link" onClick={()=>guard(onBack)}>← Client roster</button><p className="eyebrow">CLIENT WORKSPACE</p><strong>{name}</strong><p>{programName??'No current program'}</p><nav aria-label="Client workspace">{(['Overview','Schedule','History','Progress','Profile'] as View[]).map(item=><button key={item} className={view===item?'selected':''} aria-current={view===item?'page':undefined} onClick={()=>setView(item)}>{item}<span aria-hidden="true">{view===item?'→':''}</span></button>)}</nav><button className="hub-link" onClick={()=>guard(onPlans)}>View programs →</button></aside>}<section className="hub-main"><header className="hub-client-head"><div><p className="eyebrow">CLIENT / {view.toUpperCase()}</p><h1>{name}</h1><p>{programName??'No current program'} {programStatus&&<span className="hub-program-status">{programStatus}</span>}</p></div><nav className="hub-secondary" aria-label="Client details and programs">{embedded&&view!=='Overview'&&<button className="hub-link" onClick={()=>setView('Overview')}>← Overview</button>}<button className="hub-link" onClick={()=>guard(onProfile)}>Profile</button>{onConnectApp&&<button className="hub-link" onClick={()=>guard(onConnectApp)}>Connect app</button>}<button className="hub-link" onClick={()=>guard(onPlans)}>View programs →</button>{onActiveProgram&&<button className="button outline" onClick={()=>guard(onActiveProgram)}>Active program</button>}{onBuildCycle&&<button className="button primary" onClick={()=>guard(onBuildCycle)}>Build training cycle</button>}</nav></header>{view==='Overview'?<div className="hub-results">{workouts}{progress}</div>:view==='History'?workouts:view==='Progress'?progress:view==='Profile'?<section className="hub-card"><h2>Client profile</h2><p>Profile information, coach-approved maxes, exercise tracking, and training reports.</p><button className="button outline" onClick={()=>guard(onProfile)}>Open profile and reports</button></section>:null}{(view==='Overview'||view==='Schedule')&&(api.getCoachAthleteCalendarV1?<AthleteSchedulePanel gym={gym} athlete={athlete} getSchedule={api.getCoachAthleteCalendarV1} full/>:<section className="hub-card"><h2>Athlete schedule</h2><p role="status">Schedule unavailable.</p></section>)}<div hidden={view!=='Overview'}><CoachNotes key={`${gym}:${athlete}`} api={api} gym={gym} athlete={athlete} onDirtyChange={setDirty}/></div></section></Container>
}
