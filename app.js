const $=id=>document.getElementById(id);
const authView=$('authView'),appView=$('appView'),notice=$('authNotice');
document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===btn));
  $('signupForm').classList.toggle('hidden',btn.dataset.screen!=='signup');
  $('loginForm').classList.toggle('hidden',btn.dataset.screen!=='login');
  notice.textContent='Demo preview: accounts and messages are not stored on a server yet.';
}));
$('signupForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=$('signupEmail').value.trim(),username=$('signupUsername').value.trim(),pw=$('signupPassword').value,confirm=$('confirmPassword').value,code=$('signupCode').value.trim();
  if(!email.toLowerCase().endsWith('@gmail.com')){notice.textContent='Please use a Gmail address.';return}
  if(pw!==confirm){notice.textContent='Your passwords do not match.';return}
  if(!/^[a-zA-Z0-9_-]{4,20}$/.test(code)){notice.textContent='Friend code must be 4–20 letters, numbers, _ or -.';return}
  notice.textContent='This is a front-end preview. Secure account creation is not connected yet, so no account was created.';
});
$('loginForm').addEventListener('submit',e=>{e.preventDefault();notice.textContent='Login is a preview only. Secure authentication has not been connected yet.'});
$('forgotButton').addEventListener('click',()=>alert('Password recovery will be added when secure authentication is connected.'));
$('googleButton').addEventListener('click',()=>alert('Google sign-in will be connected during backend setup.'));
$('newGroupButton').addEventListener('click',()=>showDialog('Create a group','Group creation will be enabled when the messaging backend is connected.','Group name'));
$('addFriendButton').addEventListener('click',()=>showDialog('Add a friend','Enter their TalkSpace username or friend code. Friend search will work once accounts are online.','Username or friend code'));
function showDialog(title,desc,placeholder){$('dialogTitle').textContent=title;$('dialogText').textContent=desc;$('dialogInput').placeholder=placeholder;$('simpleDialog').showModal()}
$('logoutButton').addEventListener('click',()=>{appView.classList.add('hidden');authView.classList.remove('hidden')});
$('chatSearch').addEventListener('input',e=>document.querySelectorAll('.chat-item').forEach(item=>item.classList.toggle('hidden',!item.textContent.toLowerCase().includes(e.target.value.toLowerCase()))));
document.querySelectorAll('.chat-item').forEach(item=>item.addEventListener('click',()=>{
 document.querySelectorAll('.chat-item').forEach(x=>x.classList.toggle('selected',x===item));
 $('activeTitle').textContent=item.dataset.chat;$('activeAvatar').textContent=item.dataset.chat[0].toUpperCase();
 $('activeSubtitle').textContent='Demo conversation';
}));
$('messageForm').addEventListener('submit',e=>{
 e.preventDefault();const input=$('messageInput'),value=input.value.trim();if(!value)return;
 const row=document.createElement('div');row.className='message sent';const bubble=document.createElement('div');bubble.className='bubble';const p=document.createElement('p');p.textContent=value;bubble.appendChild(p);row.appendChild(bubble);$('messages').appendChild(row);input.value='';$('messages').scrollTop=$('messages').scrollHeight;
});
