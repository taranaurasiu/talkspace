const $ = id => document.getElementById(id);

const authView = $('authView');
const appView = $('appView');
const notice = $('authNotice');
const db = window.talkspaceDB;

function showNotice(message) {
  notice.textContent = message;
}

function showApp(user) {
  authView.classList.add('hidden');
  appView.classList.remove('hidden');

  $('profileName').textContent =
    user.user_metadata?.username || user.email || 'Your profile';
}

async function saveProfile(user) {
  const username = user.user_metadata?.username;
  const friendCode = user.user_metadata?.friend_code;

  if (!username || !friendCode) return;

  const { error } = await db.from('profiles').upsert({
    id: user.id,
    username,
    friend_code: friendCode
  }, { onConflict: 'id' });

  if (error) throw error;
}

// Check existing login session
if (!db) {
  showNotice('Database connection unavailable. Please refresh.');
} else {
  db.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      showNotice('Session error: ' + error.message);
      return;
    }

    if (data.session) {
      showApp(data.session.user);

      try {
        await saveProfile(data.session.user);
      } catch (err) {
        showNotice('Profile setup needs attention: ' + err.message);
      }
    }
  });
}

// Signup and login tabs
document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(tab => {
      tab.classList.toggle('active', tab === btn);
    });

    $('signupForm').classList.toggle(
      'hidden', btn.dataset.screen !== 'signup'
    );

    $('loginForm').classList.toggle(
      'hidden', btn.dataset.screen !== 'login'
    );

    showNotice('Welcome to TalkSpace!');
  });
});

// Create account
$('signupForm').addEventListener('submit', async e => {
  e.preventDefault();

  const email = $('signupEmail').value.trim();
  const username = $('signupUsername').value.trim();
  const password = $('signupPassword').value;
  const confirm = $('confirmPassword').value;
  const code = $('signupCode').value.trim();

  if (!db) return showNotice('Database connection unavailable.');

  if (!email.toLowerCase().endsWith('@gmail.com')) {
    return showNotice('Please use a Gmail address.');
  }

  if (password !== confirm) {
    return showNotice('Your passwords do not match.');
  }

  if (username.length < 3 || username.length > 24) {
    return showNotice('Username must be 3–24 characters.');
  }

  if (!/^[a-zA-Z0-9_-]{4,20}$/.test(code)) {
    return showNotice('Friend code must be 4–20 letters, numbers, _ or -.');
  }

  showNotice('Creating your account...');

  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          friend_code: code
        }
      }
    });

    if (error) throw error;

    if (data.session) {
      await saveProfile(data.user);
      showApp(data.user);
      showNotice('Welcome to TalkSpace!');
    } else {
      showNotice(
        'Account created! Check your email to confirm your account, then log in.'
      );
    }
  } catch (err) {
    showNotice('Signup error: ' + err.message);
  }
});

// Log in
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();

  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;

  if (!db) return showNotice('Database connection unavailable.');

  showNotice('Logging in...');

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await saveProfile(data.user);
    showApp(data.user);
    showNotice('You are logged in!');
  } catch (err) {
    showNotice('Login error: ' + err.message);
  }
});

// Password recovery
$('forgotButton').addEventListener('click', async () => {
  const email = $('loginEmail').value.trim();

  if (!email) {
    return showNotice('Enter your Gmail address first.');
  }

  try {
    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/talkspace/'
    });

    if (error) throw error;

    showNotice('Password reset instructions sent if that account exists.');
  } catch (err) {
    showNotice('Recovery error: ' + err.message);
  }
});

// Google sign-in placeholder
$('googleButton').addEventListener('click', () => {
  showNotice('Google sign-in needs to be configured in Supabase first.');
});

// Dialogs
function showDialog(title, desc, placeholder) {
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = desc;
  $('dialogInput').placeholder = placeholder;
  $('simpleDialog').showModal();
}

$('newGroupButton').addEventListener('click', () => {
  showDialog(
    'Create a group',
    'Group creation is coming soon.',
    'Group name'
  );
});



// Logout
$('logoutButton').addEventListener('click', async () => {
  if (!db) return showNotice('Database connection unavailable.');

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

// Conversation selection
document.querySelectorAll('.chat-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.chat-item').forEach(chat => {
      chat.classList.toggle('selected', chat === item);
    });

    $('activeTitle').textContent = item.dataset.chat;
    $('activeAvatar').textContent =
      item.dataset.chat[0].toUpperCase();
    $('activeSubtitle').textContent = 'Demo conversation';
  });
});


let talkspaceCurrentUser = null;
let talkspaceActiveRecipient = null;
const talkspaceDisplayedMessages = new Set();
async function loadTalkSpaceFriends() {
  const { data, error } = await db
    .from('friendships')
    .select('*')
    .or(
      `user1_id.eq.${talkspaceCurrentUser.id},user2_id.eq.${talkspaceCurrentUser.id}`
    );

  if (error) {
    console.error('Could not load friends:', error);
    return;
  }

  for (const friendship of data) {
    const friendId =
      friendship.user1_id === talkspaceCurrentUser.id
        ? friendship.user2_id
        : friendship.user1_id;

    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('username')
      .eq('id', friendId)
      .single();

    if (!profileError && profile) {
      addFriendToSidebar(friendId, profile.username);
    }
  }
}
async function initializeTalkSpaceMessaging() {
  const { data, error } = await db.auth.getUser();

  if (error || !data.user) {
    console.error('Could not identify logged-in user:', error);
    return;
  }

  talkspaceCurrentUser = data.user;
await loadTalkSpaceFriends();
  db.channel('talkspace-live-messages')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `recipient_id=eq.${talkspaceCurrentUser.id}`
      },
      payload => {
        if (payload.new.sender_id === talkspaceActiveRecipient) {
          displayTalkSpaceMessage(payload.new);
        }
      }
    )
    .subscribe();
}

function displayTalkSpaceMessage(message) {
  if (talkspaceDisplayedMessages.has(message.id)) return;

  talkspaceDisplayedMessages.add(message.id);

  const row = document.createElement('div');
  row.className = message.sender_id === talkspaceCurrentUser.id
    ? 'message sent'
    : 'message received';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const p = document.createElement('p');
  p.textContent = message.content;

  bubble.appendChild(p);
  row.appendChild(bubble);

  $('messages').appendChild(row);
  $('messages').scrollTop = $('messages').scrollHeight;
}

window.openTalkSpaceConversation = async function(userId, username) {
  talkspaceActiveRecipient = userId;
  talkspaceDisplayedMessages.clear();

  $('messages').innerHTML = '';
  $('activeTitle').textContent = username;
  $('activeAvatar').textContent = username.charAt(0).toUpperCase();
  $('activeSubtitle').textContent = 'TalkSpace conversation';

  const { data, error } = await db
    .from('messages')
    .select('*')
    .or(
      `and(sender_id.eq.${talkspaceCurrentUser.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${talkspaceCurrentUser.id})`
    )
    .order('created_at', { ascending: true });

  if (error) {
    showNotice('Could not load messages: ' + error.message);
    return;
  }

  data.forEach(displayTalkSpaceMessage);
};

$('messageForm').addEventListener('submit', async event => {
  event.preventDefault();

  const input = $('messageInput');
  const content = input.value.trim();

  if (!content) return;

  if (!talkspaceCurrentUser || !talkspaceActiveRecipient) {
    showNotice('Add a friend first, then open their conversation.');
    return;
  }

  input.disabled = true;

  const { data, error } = await db
    .from('messages')
    .insert({
      sender_id: talkspaceCurrentUser.id,
      recipient_id: talkspaceActiveRecipient,
      content
    })
    .select()
    .single();

  input.disabled = false;

  if (error) {
    showNotice('Message failed: ' + error.message);
    return;
  }

  displayTalkSpaceMessage(data);
  input.value = '';
  input.focus();
});

initializeTalkSpaceMessaging();


// Friend code search
window.talkspaceRecipientId = null;

$('addFriendButton').addEventListener('click', () => {
  showDialog(
    'Add a friend',
    'Enter their exact TalkSpace friend code.',
    'Friend code'
  );
});

$('dialogAction').addEventListener('click', async (event) => {
  event.preventDefault();

  const friendCode = $('dialogInput').value.trim();

  if (!friendCode) {
    showNotice('Enter a friend code first.');
    return;
  }

  const { data, error } = await db.rpc(
    'find_user_by_friend_code',
    { p_friend_code: friendCode }
  );

  if (error) {
    showNotice('Search failed: ' + error.message);
    return;
  }

  if (!data || data.length === 0) {
    showNotice('No user found with that friend code.');
    return;
  }

  window.talkspaceRecipientId = data[0].user_id;
  
window.openTalkSpaceConversation(
  data[0].user_id,
  data[0].username
);
  $('simpleDialog').close();
  $('dialogInput').value = '';

  showNotice('Found ' + data[0].username + '! Friend selected.');
});
// ===============================
// FRIEND SYSTEM
// ===============================

window.talkspaceRecipientId = null;

async function addFriendToSidebar(userId, username) {
  const chatList = document.querySelector('.chat-list');

  if (chatList.querySelector(`[data-user-id="${userId}"]`)) return;

  const item = document.createElement('button');
  item.className = 'chat-item';
  item.dataset.userId = userId;

  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.textContent = username.charAt(0).toUpperCase();

  const details = document.createElement('span');

  const name = document.createElement('b');
  name.textContent = username;

  const preview = document.createElement('small');
  preview.textContent = 'Loading messages...';

  details.appendChild(name);
  details.appendChild(preview);
  item.appendChild(avatar);
  item.appendChild(details);

  item.addEventListener('click', () => {
    document.querySelectorAll('.chat-item').forEach(chat => {
      chat.classList.remove('active');
    });

    item.classList.add('active');
    showNormalChat();
    window.openTalkSpaceConversation(userId, username);
  });

  chatList.appendChild(item);

  const { data, error } = await db
    .from('messages')
    .select('content, created_at')
    .or(
      `and(sender_id.eq.${talkspaceCurrentUser.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${talkspaceCurrentUser.id})`
    )
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) {
    console.error('Could not load chat preview:', error);
    preview.textContent = 'Start a conversation';
    return;
  }

  if (data && data.length > 0) {
    const latest = data[0];

    preview.textContent =
      latest.content.length > 28
        ? latest.content.slice(0, 28) + '...'
        : latest.content;
  } else {
    preview.textContent = 'Start a conversation';
  }
}

    item.classList.add('active');
    showNormalChat();
    window.openTalkSpaceConversation(userId, username);
  });

  chatList.appendChild(item);
}

$('addFriendButton').addEventListener('click', () => {
  showDialog(
    'Add a friend',
    'Enter their exact TalkSpace friend code.',
    'Friend code'
  );
});

$('dialogAction').addEventListener('click', async (event) => {
  event.preventDefault();

  const friendCode = $('dialogInput').value.trim();

  if (!friendCode) {
    showNotice('Enter a friend code first.');
    return;
  }

  const { data, error } = await db.rpc(
    'find_user_by_friend_code',
    { p_friend_code: friendCode }
  );

  if (error) {
    showNotice('Search failed: ' + error.message);
    return;
  }

  if (!data || data.length === 0) {
    showNotice('No user found with that friend code.');
    return;
  }

  const friend = data[0];

  if (friend.user_id === talkspaceCurrentUser.id) {
    showNotice("You can't add yourself!");
    return;
  }

  const ids = [
    talkspaceCurrentUser.id,
    friend.user_id
  ].sort();

  const { error: saveError } = await db
    .from('friendships')
    .upsert({
      user1_id: ids[0],
      user2_id: ids[1]
    }, {
      onConflict: 'user1_id,user2_id',
      ignoreDuplicates: true
    });

  if (saveError) {
    showNotice('Could not save friend: ' + saveError.message);
    return;
  }

  window.talkspaceRecipientId = friend.user_id;

  addFriendToSidebar(friend.user_id, friend.username);

  window.openTalkSpaceConversation(
    friend.user_id,
    friend.username
  );

  $('simpleDialog').close();
  $('dialogInput').value = '';

  showNotice('Friend added: ' + friend.username + '!');
});
// ===============================
// TALKAI CONNECTION
// ===============================

const talkAIButton = $('talkAIButton');
const talkAIView = $('talkAIView');
const talkAINewChat = $('talkAINewChat');
const talkAIMessages = $('talkAIMessages');
const talkAIForm = $('talkAIForm');
const talkAIInput = $('talkAIInput');

let talkAIMode = 'smart';

function showTalkAI() {
  document.querySelectorAll('.chat-area').forEach(area => {
    area.classList.toggle('hidden', area !== talkAIView);
  });
}

function showNormalChat() {
  talkAIView.classList.add('hidden');

  const normalChat = document.querySelector(
    '.chat-area:not(#talkAIView)'
  );

  if (normalChat) normalChat.classList.remove('hidden');
}

function addTalkAIMessage(content, type = 'received') {
  const row = document.createElement('div');
  row.className = `message ${type}`;

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  const p = document.createElement('p');
  p.textContent = content;

  bubble.appendChild(p);
  row.appendChild(bubble);
  talkAIMessages.appendChild(row);

  talkAIMessages.scrollTop = talkAIMessages.scrollHeight;

  return row;
}

// Open TalkAI
talkAIButton.addEventListener('click', showTalkAI);

// Return to normal chats
document.querySelectorAll('.chat-item').forEach(item => {
  item.addEventListener('click', showNormalChat);
});

// Select AI mode
talkAIView.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', () => {
    talkAIMode = button.dataset.mode;

    talkAIView.querySelectorAll('[data-mode]').forEach(btn => {
      btn.classList.toggle('active', btn === button);
    });
  });
});

// Start a new chat
talkAINewChat.addEventListener('click', () => {
  talkAIMessages.innerHTML = '';

  addTalkAIMessage(
    'Hey! I am TalkAI. What would you like to talk about?'
  );
});

// Send message to TalkAI
talkAIForm.addEventListener('submit', async event => {
  event.preventDefault();

  const message = talkAIInput.value.trim();

  if (!message) return;

  if (!db) {
    addTalkAIMessage('Database connection unavailable.');
    return;
  }

  const { data: sessionData } = await db.auth.getSession();

  if (!sessionData.session) {
    addTalkAIMessage('Please log in to use TalkAI.');
    return;
  }

  addTalkAIMessage(message, 'sent');
  talkAIInput.value = '';
  talkAIInput.disabled = true;

  const sendButton = talkAIForm.querySelector(
    'button[type="submit"]'
  );

  if (sendButton) sendButton.disabled = true;

  const loadingMessage = addTalkAIMessage(
    'TalkAI is thinking...'
  );

  try {
    const { data, error } = await db.functions.invoke('talkai', {
      body: {
        message,
        mode: talkAIMode
      }
    });

    if (error) throw error;

    loadingMessage.remove();

    if (!data || !data.reply) {
      throw new Error('TalkAI returned an empty response.');
    }

    addTalkAIMessage(data.reply);

  } catch (error) {
    loadingMessage.remove();

    console.error('TalkAI error:', error);

    addTalkAIMessage(
      'Sorry! TalkAI could not respond. Please try again.'
    );
  } finally {
    talkAIInput.disabled = false;

    if (sendButton) sendButton.disabled = false;

    talkAIInput.focus();
  }
});
