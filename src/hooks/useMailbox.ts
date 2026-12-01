import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  addMailEntry,
  claimAllMailRewards,
  claimMailReward,
  countUnclaimedRewards,
  countUnreadMails,
  deleteMailEntry,
  deleteReadMails,
  getMailboxEntries,
  markAllMailsAsRead,
  markMailAsRead,
  removeSampleMails,
  subscribeMailbox,
  toggleMailStar,
  type CreateMailEntryInput,
  type MailFilterTab,
} from '../shared/mailboxStore';

export function useMailbox() {
  const entries = useSyncExternalStore(subscribeMailbox, getMailboxEntries, getMailboxEntries);

  const unreadCount = useMemo(() => countUnreadMails(entries, 'all'), [entries]);
  const unreadWarsCount = useMemo(() => countUnreadMails(entries, 'wars'), [entries]);
  const unreadAllianceCount = useMemo(() => countUnreadMails(entries, 'alliance'), [entries]);
  const unreadSystemCount = useMemo(() => countUnreadMails(entries, 'system'), [entries]);
  const unreadReportsCount = useMemo(() => countUnreadMails(entries, 'reports'), [entries]);
  const unreadStarredCount = useMemo(() => countUnreadMails(entries, 'starred'), [entries]);
  const unreadRewardsSystemCount = useMemo(
    () => countUnreadMails(entries, 'rewards_system'),
    [entries]
  );
  const unclaimedCount = useMemo(() => countUnclaimedRewards(entries), [entries]);

  const addMail = useCallback((input: CreateMailEntryInput) => addMailEntry(input), []);
  const markRead = useCallback((mailId: string) => markMailAsRead(mailId), []);
  const toggleStar = useCallback((mailId: string) => toggleMailStar(mailId), []);
  const markAllRead = useCallback((tab?: MailFilterTab) => markAllMailsAsRead(tab), []);
  const claimReward = useCallback((mailId: string) => claimMailReward(mailId), []);
  const claimAllRewards = useCallback(
    (markAllReadToo = true) => claimAllMailRewards(markAllReadToo),
    []
  );
  const deleteMail = useCallback(
    (mailId: string, opts?: { allowDeleteUnclaimed?: boolean }) => deleteMailEntry(mailId, opts),
    []
  );
  const deleteRead = useCallback(
    (opts?: { keepUnclaimedRewards?: boolean; keepStarred?: boolean; tab?: MailFilterTab }) =>
      deleteReadMails(opts),
    []
  );
  const clearSamples = useCallback(() => removeSampleMails(), []);

  return {
    entries,
    unreadCount,
    unreadWarsCount,
    unreadAllianceCount,
    unreadSystemCount,
    unreadReportsCount,
    unreadStarredCount,
    unreadRewardsSystemCount,
    unclaimedCount,
    addMail,
    markRead,
    toggleStar,
    markAllRead,
    claimReward,
    claimAllRewards,
    deleteMail,
    deleteRead,
    clearSamples,
  };
}
