// Keep native inputs/autocomplete/validation. The visibility control is outside
// the label and never changes the input value or submits its form.
export function enhancePasswords(root=document){
 for(const input of root.querySelectorAll('input[type=password]:not([readonly])')){
  const label=input.closest('label');if(!label)continue;
  const name=label.textContent.trim();input.id||=input.form.id+'-'+input.name;
  const field=document.createElement('div');field.className='password-field';field.hidden=label.hidden;
  if(label.id){field.id=label.id;label.removeAttribute('id');}
  label.before(field);field.append(label);label.htmlFor=input.id;
  const frame=document.createElement('div');frame.className='password-input';field.append(frame);
  if(input.form.id==='login-form'&&window.portalIcon)frame.append(window.portalIcon('lock'));
  frame.append(input);
  const button=document.createElement('button');button.type='button';button.className='quiet password-toggle';button.dataset.passwordToggle='';button.setAttribute('aria-controls',input.id);frame.append(button);
  function setVisible(visible){
   input.type=visible?'text':'password';
   const title=(visible?'隐藏':'显示')+name;
   button.setAttribute('aria-label',title);
   button.setAttribute('aria-pressed',String(visible));
   button.title=title;
   button.replaceChildren(window.portalIcon?.(visible?'eyeOff':'eye')||document.createTextNode(visible?'隐藏':'显示'));
  }
  button.addEventListener('click',()=>setVisible(input.type==='password'));
  input.form.addEventListener('reset',()=>setVisible(false));
  setVisible(false);
 }
}
