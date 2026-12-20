const $ = id => document.getElementById(id);

// Demo group and friend dialogs
function showDialog(title, desc, placeholder) {
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = desc;
  $('dialogInput').placeholder = placeholder;
  $('simpleDialog').showModal();
}

$('newGroupButton').addEventListener('click', () =>
  showDialog('Create a group', 'Group creation is coming soon.', 'Group name')
);

$('addFriendButton').addEventListener('click', () =>
  showDialog('Add a friend', 'Friend search is coming soon.', 'Username or friend code')
);

// Logout
$('logoutButton').addEventListener('click', async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    showNotice('Logout error: ' + error.message);
    return;
  }

  appView.classList.add('hidden');
  authView.classList.remove('hidden');
  showNotice('You have logged out.');
});

// Search conversations
$('chatSearch').addEventListener('input', e => {
  document.querySelectorAll('.chat-item').forEach(item => {
    item.classList.toggle(
      'hidden',
      !item.textContent.toLowerCase().includes(
        e.target.value.toLowerCase()
      )
    );
  });
});

// Demo conversation selection
document.querySelectorAll('.chat-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.chat-item').forEach(x =>
      x.classList.toggle('selected', x === item)
    );

    $('activeTitle').textContent = item.dataset.chat;
    $('activeAvatar').textContent = item.dataset.chat[0].toUpperCase();
    $('activeSubtitle').textContent = 'Demo conversation';
  });
});

// Demo-only message sending
$('messageForm').addEventListener('submit', e => {
  e.preventDefault();

  const input = $('messageInput');
  const value = input.value.trim();

  if (!value) return;

  const row = document.createElement('div');
  row.className = 'message sent';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const p = document.createElement('p');
  p.textContent = value;

  bubble.appendChild(p);
  row.appendChild(bubble);
  $('messages').appendChild(row);

  input.value = '';
  $('messages').scrollTop = $('messages').scrollHeight;
});
