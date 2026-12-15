export type AdminUsage = {
  days: 7 | 30;
  timeZone: "UTC";
  from: string;
  to: string;
  generatedAt: string;
  totals: {
    readers: number;
    verifiedReaders: number;
    catalogBooks: number;
    libraryEntries: number;
    posts: number;
    reviews: number;
    signedInReaders: number;
  };
  period: {
    newReaders: number;
    activeReaders: number;
    posts: number;
    reviews: number;
    readingUpdates: number;
  };
  daily: {
    date: string;
    readers: number;
    posts: number;
    reviews: number;
    readingUpdates: number;
  }[];
};
