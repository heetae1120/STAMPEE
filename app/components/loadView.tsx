import {lazy, type ComponentType} from 'react';

function ConnectionError(){
  return <section role="alert" className="wrap discovery">
    <h2>화면을 불러오지 못했어요</h2>
    <p>연결 상태를 확인하고 다시 열어 주세요.</p>
    <button className="btn" type="button" onClick={()=>location.reload()}>화면 다시 열기</button>
  </section>;
}

// A cancelled ES module can remain in the document's module map. Let the
// reader reload a fresh document without replaying any mutation or form.
export function loadView<P extends object>(load:()=>Promise<{default:ComponentType<P>}>){
  return lazy(async()=>{
    try{return await load()}
    catch(error){
      if(error instanceof TypeError&&/dynamically imported module|module script|importing a module/i.test(error.message))
        return {default:ConnectionError};
      throw error;
    }
  });
}
