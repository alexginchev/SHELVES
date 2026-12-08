// A local sizing fixture, not a bypass for production Turnstile.
module.exports = `window.turnstile={render(node,options){
const frame=document.createElement('iframe');const id='test-widget-'+Math.random().toString(36).slice(2);
frame.id=id;frame.title='Security check (test fixture)';frame.dataset.testWidget=options.size;
frame.style.cssText='display:block;border:0;flex-shrink:0;'+(options.size==='compact'?'width:150px;height:140px;':'width:100%;min-width:300px;height:65px;');
frame.srcdoc='<html><body style="margin:0;box-sizing:border-box;border:1px solid #bbb;background:#fafafa;color:#222;height:100%;font:12px Arial;display:grid;place-items:center">Security check<br>(test fixture)</body></html>';
node.replaceChildren(frame);setTimeout(()=>{if(frame.isConnected)options.callback(options.action+':fixture');},20);return id;
},remove(id){document.getElementById(id)?.remove();}};`;
