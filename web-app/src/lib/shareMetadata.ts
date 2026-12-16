const preview = {
  url: "https://www.escoapesca.it/assets/escoapesca-share-v1.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "EscoAPesca",
};

export function shareMetadata(title: string, description: string, url: string) {
  return {
    title,
    description,
    openGraph: {
      type: "website",
      locale: "it_IT",
      siteName: "EscoAPesca",
      url,
      title,
      description,
      images: [preview],
    },
    twitter: { card: "summary_large_image", title, description, images: [preview.url] },
  };
}
