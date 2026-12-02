export const maxPrintPhotos = 10

// The browser shrinks every photo before it is sent. The server's own limit is 2 MB.
export const printPhotoLimits = { untouchedBytes: 0, longestEdge: 1600 }
