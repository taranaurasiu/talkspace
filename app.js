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

$('addFriendButton').addEventListener('click', () => {
  showDialog(
    'Add a friend',
    'Friend search is coming soon.',
    'Username or friend code'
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

  $('simpleDialog').close();
  $('dialogInput').value = '';

  showNotice('Found ' + data[0].username + '! Friend selected.');
});
