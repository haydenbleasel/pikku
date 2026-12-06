# pikku

## 1.0.3

### Patch Changes

- fcc2d9a: What is left for Pikku is now counted by the address it was sent from, as well as by the visitor. A visitor is only a cookie, and one who threw it away was a new visitor with a new day's gift to leave. Three things a day may now be left from one address, whoever leaves them, and nine tries made. A visitor at an address the day's three have been left from is told there is nothing more to leave today.
  
  The address is never written down. A gift is kept with a mark in its place, made from the network and the day and signed with the world's own secret. It is another mark the next day, it cannot be turned back into an address, and it is wiped from the gift when its day is over.
- 8fb2342: The diary says so when another day cannot be reached, and offers the way back to today. It used to go on showing the day it had open, with nothing to say that this was not the day asked for, and stopped keeping up with what was new.
- ccbbcec: A note or a name left for Pikku can no longer carry hidden characters, and a note can no longer end the quotation it is told to Pikku in. Characters that take up no room on the page are taken out, and double quotation marks of every kind become plain single ones, so a note such as `Hello" said the keeper` reads `Hello' said the keeper`.
- 1be049a: A picture that says how big it is more than once is turned away at the door. The size that was checked was the last one given, and what draws a picture may go by the first.
- 0aa19f9: The diary no longer shows the same thought twice in a row. When the island refused what Pikku asked for, the mind often gave the same thought again, word for word, with its next try, and both were shown. They are now read back as one thought, with what Pikku did about it in the end.
- 96b9c4c: Every answer now tells a browser how to treat it. Nothing the world answers can be shown in a frame or have anything loaded from it, and a page of the site can be framed only by the site itself, so no other site can lay one of Pikku's pages under something of its own for a visitor to press. Each is also to be taken for the kind of thing it says it is.
- e2d6df0: A picture that is not to be kept is always deleted in the end. If it could not be deleted when Pikku let its gift go, nothing tried again; now any that are left are deleted whenever a gift is looked at and whenever the world wakes. A gift is also written down before its picture is stored, so no picture can be stored that the world does not know of.
- 8cddd30: One address can no longer ask the world without end. The world is one Durable Object, which gives Pikku's mind its turns between answers, so a flood from one place could crowd Pikku out. The Worker now counts before it asks the object anything: 600 requests a minute that only read, and 30 that leave a gift or ask anything under `/api/admin`. One over is answered `429`, with when to ask again.
  
  Running your own: the two counts are new `ratelimits` in `wrangler.jsonc`, which a deploy sets up by itself.
- 28c553a: Sound that could not start tries again at the next click, tap or key. A browser that refused it, or a part of it that did not arrive, used to leave the island silent until the page was loaded again.
- 00cef42: The docs have tabs across the top: World, which goes back to the island, Docs, API and Changelog.
- 71518ea: Two fixes to the admin page. Pressing Lock while a pause or a resume was still being answered no longer opens the page again with no secret behind it. And trying the same secret again, after the island could not be reached, asks the island at once and not ten seconds later.
- b9f820d: The admin page no longer keeps the admin secret in the tab's storage. It is held in the page's memory while the page is open and written down nowhere, so a page that is loaded again asks for it again. A password manager can fill it in.
- 3b2c109: The API has a reference of its own, at `/api`, built from an OpenAPI description of it in `openapi.yaml`. There is a page for each request, with what it takes, what it answers and an example of each. The pages only describe: nothing is sent from them. It takes the place of the page that described the API by hand, whose address now leads to it.
- 83f6719: The site has a changelog, at `/changelog`, with an entry for each release. It is read from the releases on GitHub, so a release's notes are written once.
- 55064b3: Leaving the day's one thing no longer hides where it went. The form gives way to "That is all you can leave today", and what it said of the gift, that it is in the letterbox, used to go with it at once. That now stays above the line.
- 75577d3: The gift form says so when Cloudflare's check that a visitor is a person cannot be loaded, and offers to try again. It used to wait without a word, with a button that could not be pressed.
- 437410d: The towel at the Cove lies flat on the sand. The beach slopes to the sea there, so the towel hung in the air at one end, and Pikku's legs went through it. The sand under the towel and the parasol is now level.
- f60837c: The watch is kept on a deployed Pikku. The Worker that a build made did not answer the cron, so the five-minute look was never taken and no word of trouble was ever sent, though nothing said so. A build now makes a Worker that does.
- db9dc2e: A request can no longer start a second, hidden copy of the world inside the one there is, with a mind and a day's budget of its own. The Agents SDK reads a longer address under `/agents/creature-agent/pikku`, or a header it keeps for itself, as the name of a child to start, and both were let through. Now the Worker passes on that one address and nothing else, the Durable Object refuses to start as the child of another, and a world that wakes takes away any copy it finds and says so in its logs.

## 1.0.2

### Patch Changes

- 7704ab0: Pikku can now tell when a gift is from someone who has left one before. When the name on a gift was on an earlier one, Pikku is told how many things that name has left, what the last was and how long ago. It goes by the name alone, whatever its capitals, and only Pikku is told: the line in the diary is the same as ever.
- ff1fd2b: Pikku now hears of a gift as soon as it has been looked at. The news used to wait for whatever Pikku had gone on to do, and for the whole of a sleep if bedtime came first, so a gift could seem to get no reaction. Now the mind's turn waits the few seconds a look takes, a Pikku that is only sitting quietly is told at once, and each gift is heard of on a turn of its own.
- 901fe14: The island no longer goes pale blue when its window changes size, or flashes now and then as it runs. The picture was emptied whenever its size or sharpness changed and stayed empty until the next frame, which was every frame while a window's edge was dragged. It now takes up a new size only as a frame is drawn, and is stretched while the edge is dragged in place of being made again at every size. When the island is built again for a slower device or a new month, the last picture stays up until the new one is ready.
- 9dc5bd3: A visitor may now leave Pikku one thing a day, where it used to be three. A note or picture that is turned away at the door is not counted as the day's gift, so it can be tried again, three times a day in all. Once the day's gift is left, the gifts page puts the form away and says to come back tomorrow.
- a8a7b94: What Pikku says out loud now shows over its head, in a bubble with quotation marks round it, under whatever Pikku is thinking. It used to be seen only in the diary's list of what happened.

## 1.0.1

### Patch Changes

- 3b9e06c: Pikku eats out of a bowl at the Leafy Patch, where it used to put its nose to the bare ground. The bowl is new: enamel with a blue rim, heaped with berries, and set down where Pikku eats. It takes the place of the basket beside the fire.
- 8381793: There is a letterbox at the Hollow, and what visitors leave for Pikku goes into it. A gift used to land somewhere on the island and lie there until Pikku happened by. Now Pikku empties the letterbox whenever it is home and awake, which it is after each of its four sleeps, then looks at what was in it one thing at a time.
  
  Anyone watching can see how much is waiting: the letterbox's flag is up, letters show at its mouth, a tag over it gives the number, and the gifts button in the corner carries the same number. Anything that was waiting about the island is in the letterbox now.
- 4041a42: Fixed Pikku's eyes staying shut, Pikku sliding along with its legs still, and the animals and fireflies not moving, on a computer that asks for reduced motion. Windows asks for it whenever its animation effects are turned off. What is alive now moves all the same. Only the sway in the wind, the shimmer of heat, the twinkle of the stars and the camera's drift back are held.
- 559cd57: The moon in the clock is drawn bigger, so that it fills the clock's round head and no longer looks lost in it.
- 99fb1b9: Fixed the camera unwinding every turn it had been spun. Left alone after being swung round and round, it now drifts back the shorter way.
- cdff9ce: The night sky has far more stars. They differ in size, brightness and colour, the brightest have four points, and over half of them lie in a river across the sky. They twinkle, come out the brightest first as it gets dark, and thin out under a bright moon.
- a97904a: On a phone, the page now opens with only the island and Pikku's thoughts showing, and the note for a first visit is not shown there. The button in the bottom corner brings up the rest.
- a715701: A button in the bottom left corner puts away everything laid over the island, for anyone who would sooner just watch, and brings it back. Pikku's thoughts still show.
- 819e142: Pikku can be heard eating. With the sound on, there is a soft chewing while Pikku has its nose in the bowl at the Leafy Patch: a few chews, a breath, and a few more. It is quieter than anything else on the island and fades out as the camera pulls back.
- 92b2e11: The page on who Pikku is now shows only what Pikku has added: what it has become, worked out, is curious about, wonders about and has come to think. The persona Pikku began with is no longer printed there.
- cbee1c4: Fixed the diary, and any other page of the viewer, going blank for up to five minutes after a release. The world now takes up a new version as soon as the site does, and a page that cannot be drawn says so and leaves the island on the screen.

## 1.0.0

### Major Changes

- 2fa970b: The first release.
