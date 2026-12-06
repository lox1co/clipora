/** Información pública de una cuenta de TikTok. Los campos ausentes son null. */
export interface AccountInfo {
  username: string;
  nickname: string | null;
  bio: string | null;
  verified: boolean | null;
  privateAccount: boolean | null;
  followers: number | null;
  following: number | null;
  likes: number | null;
  videoCount: number | null;
  avatarUrl: string | null;
  profileUrl: string;
}
