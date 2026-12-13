# Board edge cases to test

- Drag piece off board → snaps back, no emit
- Double-click move while `pending` → second move ignored until ack
- Ack arrives after the opponent's next move (reordering) → use `ply`, not arrival order
- Premove becomes illegal after opponent's move → cleared silently with a subtle flash
- Promotion picker open when the opponent flags → picker closes, game-over dialog shows
- Board flipped mid-game → highlights and arrows follow orientation
- Window resized during drag → no stuck ghost piece
- Reconnect during own turn → clock restored from server, pending move re-sent only if the server lacks it (check ply)
- Review mode: clicking a move jumps the board; arrows for best move drawn from the review data
- Reduced motion: piece moves are instant, no shake animation
