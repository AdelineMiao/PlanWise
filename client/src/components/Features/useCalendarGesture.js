import {useCallback,useEffect,useRef,useState} from 'react';
import {dayKey,DAY_MINUTES,HOUR_HEIGHT,snappedTimeRange,conflictingEvents} from './calendarMath';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const coordinateMinute=(y,rect)=>clamp((y-rect.top)*60/HOUR_HEIGHT,0,DAY_MINUTES);
const threshold=5;

export default function useCalendarGesture({gridRef,dates,allEvents,busy,onSelect,onRequestChange,range}) {
  const session=useRef(null),frame=useRef(null),ignoreClickUntil=useRef(0);
  const latest=useRef({dates,allEvents,busy,onSelect,onRequestChange});
  latest.current={dates,allEvents,busy,onSelect,onRequestChange};
  const [preview,setPreview]=useState(null);
  const cancel=useCallback(()=>{
    const current=session.current;
    session.current=null;
    if(frame.current!==null){window.cancelAnimationFrame(frame.current);frame.current=null;}
    if(current){
      const grid=gridRef.current;
      try{if(grid?.hasPointerCapture?.(current.pointerId))grid.releasePointerCapture(current.pointerId);}catch{}
      ignoreClickUntil.current=Date.now()+150;
      setPreview(null);
    }
  },[gridRef]);
  const update=useCallback((x,y)=>{
    const current=session.current,grid=gridRef.current;
    if(!current||!grid)return;
    current.x=x;current.y=y;
    if(!current.dragging&&Math.hypot(x-current.startX,y-current.startY)<threshold)return;
    current.dragging=true;
    const viewport=grid.getBoundingClientRect();
    const columns=Array.from(grid.querySelectorAll('[data-calendar-day]'));
    if(!columns.length)return;
    // Keep coordinates within the viewport while scrolling; actual column
    // rectangles move with both axes and account for sticky hour gutter.
    const px=clamp(x,viewport.left+Math.min(56,viewport.width/4),viewport.right-2);
    const py=clamp(y,viewport.top+Math.min(50,viewport.height/4),viewport.bottom-2);
    const distance=rect=>px<rect.left?rect.left-px:px>rect.right?px-rect.right:0;
    const column=columns.reduce((best,c)=>!best||distance(c.getBoundingClientRect())<distance(best.getBoundingClientRect())?c:best,null);
    const date=latest.current.dates.find(d=>dayKey(d)===column?.dataset.calendarDay);
    if(!date)return;
    const minute=coordinateMinute(py,column.getBoundingClientRect());
    const interval=snappedTimeRange(current.event,current.mode,current.anchorDay,current.anchorMinute,date,minute);
    const candidate={...current.event,...interval};
    const conflicts=conflictingEvents(candidate,latest.current.allEvents);
    const next={candidate,conflicts,mode:current.mode};
    current.preview=next;
    setPreview(prev=>prev&&+prev.candidate.start===+candidate.start&&+prev.candidate.end===+candidate.end&&
      prev.conflicts.map(e=>e.id).join()===conflicts.map(e=>e.id).join()?prev:next);
  },[gridRef]);
  const tick=useCallback(()=>{
    const current=session.current,grid=gridRef.current;
    if(!current||!current.dragging||!grid){frame.current=null;return;}
    const rect=grid.getBoundingClientRect(),edge=42;
    const speed=distance=>Math.min(17,Math.max(0,(edge-distance)/2.5));
    const dx=current.x<rect.left+52+edge?-speed(current.x-(rect.left+52)):current.x>rect.right-edge?speed(rect.right-current.x):0;
    const dy=current.y<rect.top+50+edge?-speed(current.y-(rect.top+50)):current.y>rect.bottom-edge?speed(rect.bottom-current.y):0;
    const beforeX=grid.scrollLeft,beforeY=grid.scrollTop;
    if(dx)grid.scrollLeft+=dx;
    if(dy)grid.scrollTop+=dy;
    if(beforeX!==grid.scrollLeft||beforeY!==grid.scrollTop)update(current.x,current.y);
    frame.current=window.requestAnimationFrame(tick);
  },[gridRef,update]);
  const begin=useCallback((e,event,mode,date)=>{
    if(latest.current.busy||session.current||e.isPrimary===false||(e.pointerType!=='touch'&&e.button!==0))return;
    const grid=gridRef.current,column=grid?.querySelector('[data-calendar-day="'+dayKey(date)+'"]');
    if(!grid||!column)return;
    e.preventDefault();e.stopPropagation();
    session.current={event:{...event,start:new Date(event.start),end:new Date(event.end)},mode,anchorDay:date,
      anchorMinute:coordinateMinute(e.clientY,column.getBoundingClientRect()),startX:e.clientX,startY:e.clientY,
      x:e.clientX,y:e.clientY,pointerId:e.pointerId,dragging:false,preview:null};
    try{grid.setPointerCapture?.(e.pointerId);}catch{}
  },[gridRef]);
  const click=useCallback((e,event)=>{
    // Mouse/touch clicks are handled on pointerup. Enter/Space and programmatic
    // activation still open the details panel for an accessible time editor.
    if(e.detail===0&&Date.now()>=ignoreClickUntil.current)latest.current.onSelect(event);
  },[]);
  useEffect(()=>{
    const move=e=>{
      const current=session.current;
      if(!current||current.pointerId!==e.pointerId)return;
      if(e.cancelable)e.preventDefault();
      update(e.clientX,e.clientY);
      if(current.dragging&&frame.current===null)frame.current=window.requestAnimationFrame(tick);
    };
    const up=e=>{
      const current=session.current,grid=gridRef.current;
      if(!current||current.pointerId!==e.pointerId)return;
      const rect=grid?.getBoundingClientRect();
      // Release outside the calendar cancels the edit rather than snapping an
      // event to an unexpected date. Escape / pointercancel also cancel.
      if(!rect||e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){cancel();return;}
      update(e.clientX,e.clientY);
      const next=current.preview,wasDragging=current.dragging,original=current.event;
      cancel();
      if(!wasDragging&&current.mode==='move'){latest.current.onSelect(original);return;}
      if(next&&(+next.candidate.start!==+original.start||+next.candidate.end!==+original.end)){
        latest.current.onRequestChange(original,next.candidate.start,next.candidate.end);
      }
    };
    const lost=e=>{if(session.current?.pointerId===e.pointerId)cancel();};
    const key=e=>{if(e.key==='Escape'&&session.current){e.preventDefault();cancel();}};
    const blur=()=>cancel();
    window.addEventListener('pointermove',move,{passive:false});
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',lost);
    window.addEventListener('lostpointercapture',lost);
    window.addEventListener('keydown',key);
    window.addEventListener('blur',blur);
    return ()=>{
      window.removeEventListener('pointermove',move);
      window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',lost);
      window.removeEventListener('lostpointercapture',lost);
      window.removeEventListener('keydown',key);
      window.removeEventListener('blur',blur);
      cancel();
    };
  },[cancel,gridRef,tick,update]);
  useEffect(()=>{cancel();},[range,cancel]);
  return {preview,begin,click,cancel};
}
