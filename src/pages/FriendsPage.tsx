import { Check, Copy, Loader2, Plus, Share2, Trash2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';

interface FriendsPageProps {
  onCreateChannelWithFriend: (friendUid: string) => void;
}

export function FriendsPage({ onCreateChannelWithFriend }: FriendsPageProps) {
  const {
    profile,
    acceptedFriends,
    incomingFriendRequests,
    outgoingFriendRequests,
    channels,
    sendFriendRequestByCode,
    respondToFriendship,
    removeFriendship,
    showToast,
  } = useApp();

  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const myCode = profile?.friendCode ?? '';

  const handleCopyCode = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      setCopied(true);
      showToast('Friend code copied.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(`Your code is ${myCode}`, 'info');
    }
  };

  const handleShareCode = async () => {
    if (!myCode) return;
    const text = `Add me on RepMates so we can start a workout streak! My friend code: ${myCode}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'RepMates Friend Code', text });
        return;
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') return;
    }
    await handleCopyCode();
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await sendFriendRequestByCode(codeInput);
      setFeedback(res);
      if (res.ok) setCodeInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send friend request. Please try again.';
      setFeedback({ ok: false, message: msg });
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const countChannelsWith = (friendUid: string) =>
    channels.filter(
      (c) => (c.status === 'active' || c.status === 'pending') && c.participantIds.includes(friendUid),
    ).length;

  return (
    <div className="space-y-6 pb-8">
      <header>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
          Friends
        </h1>
        <p className="text-sm text-[#8F98A6] mt-1.5">
          Share your private 8-character code or add a friend by theirs. Both sides must accept before a friendship starts.
        </p>
      </header>

      {/* Top 2-column split: My Code + Add by Code */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-[#8F98A6]">Your Friend Code</p>
            <p className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.18em] text-[#C8F135] mt-2 select-all">
              {myCode || '--------'}
            </p>
            <p className="text-xs text-[#8F98A6] mt-2">
              Friends enter this code to send you a request.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex-1 min-h-[46px] rounded-xl bg-[#191D24] border border-[#252A33] hover:bg-[#252A33] text-[#F4F6F8] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-[#C8F135]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={handleShareCode}
              className="flex-1 min-h-[46px] rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share Code
            </button>
          </div>
        </section>

        <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
          <div>
            <p className="text-xs font-semibold text-[#8F98A6]">Add a Friend</p>
            <h2 className="font-display text-2xl font-bold tracking-wide mt-1">
              Enter Friend Code
            </h2>
          </div>

          <form onSubmit={handleAddFriend} className="space-y-3">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 8),
                );
                setFeedback(null);
              }}
              placeholder="e.g. RP7K2M9X"
              aria-label="Friend code"
              className="w-full min-h-[52px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-4 font-mono text-lg font-bold tracking-[0.18em] text-[#F4F6F8] placeholder:text-[#8F98A6]/45 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm"
            />
            <button
              type="submit"
              disabled={submitting || codeInput.length !== 8}
              className="w-full min-h-[48px] rounded-xl bg-[#F4F6F8] hover:bg-white disabled:opacity-40 text-[#090A0C] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Send Friend Request
            </button>
            {feedback && (
              <p className={`text-sm font-medium ${feedback.ok ? 'text-[#C8F135]' : 'text-[#FF7A3D]'}`}>
                {feedback.message}
              </p>
            )}
          </form>
        </section>
      </div>

      {/* Incoming friend requests (always visible) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#FF7A3D]">
            Friend Requests ({incomingFriendRequests.length})
          </h2>
          {incomingFriendRequests.length > 0 && (
            <span className="text-xs font-mono font-bold text-[#C8F135]">Action needed</span>
          )}
        </div>
        {incomingFriendRequests.length === 0 ? (
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#F4F6F8]">No friend requests right now</p>
            <p className="text-xs text-[#8F98A6]">
              When someone adds you using your friend code above, their request will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#FF5A1F]/40 rounded-2xl overflow-hidden">
            {incomingFriendRequests.map((req) => (
              <div key={req.id} className="p-4 flex items-center gap-3">
                <Avatar src={req.requesterPhoto} name={req.requesterName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{req.requesterName}</p>
                  <p className="text-xs font-mono text-[#8F98A6]">{req.requesterCode}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => respondToFriendship(req, false)}
                    aria-label="Decline request"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToFriendship(req, true)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#C8F135] text-[#090A0C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Outgoing pending requests */}
      {outgoingFriendRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide">Sent Requests</h2>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {outgoingFriendRequests.map((req) => (
              <div key={req.id} className="p-4 flex items-center gap-3">
                <Avatar src={req.recipientPhoto} name={req.recipientName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{req.recipientName}</p>
                  <p className="text-xs text-[#8F98A6]">
                    Pending acceptance · <span className="font-mono">{req.recipientCode}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFriendship(req.id)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#191D24] border border-[#252A33] text-xs font-semibold text-[#8F98A6] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Accepted friends */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold tracking-wide">
          My Friends ({acceptedFriends.length})
        </h2>
        {acceptedFriends.length === 0 ? (
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-8 text-center space-y-2">
            <p className="font-semibold text-[#F4F6F8]">No friends added yet</p>
            <p className="text-sm text-[#8F98A6] max-w-md mx-auto">
              Send your friend code to a training partner. Once they accept, you can create shared challenges together.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {acceptedFriends.map((f) => {
              const chCount = countChannelsWith(f.uid);
              return (
                <div key={f.friendshipId} className="p-4 flex items-center gap-3">
                  <Avatar src={f.photoURL} name={f.displayName} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{f.displayName}</p>
                    <p className="text-xs text-[#8F98A6] truncate">
                      <span className="font-mono">{f.friendCode}</span> · {chCount} {chCount === 1 ? 'challenge' : 'challenges'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCreateChannelWithFriend(f.uid)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Challenge
                    </button>
                    {confirmRemoveId === f.friendshipId ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await removeFriendship(f.friendshipId);
                          setConfirmRemoveId(null);
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#F4F6F8] text-[#090A0C] text-xs font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(f.friendshipId)}
                        aria-label={`Remove ${f.displayName}`}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-[#FF7A3D] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
