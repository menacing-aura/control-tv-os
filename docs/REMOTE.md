# Remote and keyboard guide

Control Room TV OS is built to be driven by a TV remote, and every button has a keyboard key that does the same thing. This page lists them all. The same list is on the TV itself: open **Settings › Controllers & Remotes** to see the **Remote guide**.

> **Lost? Press Home.** Home (or **H** on a keyboard) takes you back to the start screen from anywhere: an app, a game, the player, the App Store, or a settings panel. In the Control Room TV OS TV session it also closes YouTube, Netflix, and other streaming or Browser windows.

TV makers who build Control Room TV OS into a TV, set-top box, or stick can change any of these keys. See [OEM-INTEGRATION.md](OEM-INTEGRATION.md).

## Every button

"Remote key" is the name the browser gives the button (`KeyboardEvent.key`), which is what Control Room TV OS listens for. Some remotes only send the keyboard key; that works too.

### Moving around

| Remote button | Keyboard | Remote key | What it does |
| --- | --- | --- | --- |
| Up, Down, Left, Right | Arrow keys | `ArrowUp` `ArrowDown` `ArrowLeft` `ArrowRight` | Move the focus. In a text field, Left and Right move the cursor. |
| OK / Select | Enter | `Enter`, `Accept` | Press the focused button. |
| Back | Esc or Backspace | `Escape`, `Backspace`, `BrowserBack`, `GoBack` | Close a panel, or go to the previous screen. In a search field, Backspace deletes a letter and goes back only when the field is empty. |
| Home | H, F1, or Home | `BrowserHome`, `Home`, `F1`, `h` | Go to the start screen from anywhere, closing panels, the player, and apps. |
| Menu | Q or F2 | `ContextMenu`, `F2`, `q` | Q always opens Quick settings (animations, sleep timer, accent, easter eggs, network, Bedtime, and the Control Center items). The Menu button on an app or title tile opens its options (Open, Pin to Home, Move left or right, Move to folder); anywhere else it opens Quick settings. |
| Notifications | N | `n` | Open the notification center: the last 30 notifications. Not inside store apps or the player, which may use the key. |
| Search | F3 or / | `BrowserSearch`, `F3`, `/` | Open Search. |
| Info | I or F4 | `Info`, `F4`, `i` | Show details for the focused title or app. |
| Channel + | Page Up | `ChannelUp`, `PageUp` | Jump up three rows. |
| Channel − | Page Down | `ChannelDown`, `PageDown` | Jump down three rows. |
| Performance overlay | G or F12 | `g`, `F12` | Show or hide the FPS and latency overlay (0.8.5, Settings › Game Mode). Developer Mode adds a debug view. |
| 0–9 | 0–9 | `0` … `9` | Start a search with that number. With **Settings › Remote › Number keys open Favorites** on (0.7.4), 1–9 on Home open the first nine Favorites instead. Inside apps that use numbers (Calculator, Trivia Night, Four in a Row), the numbers go to the app. |

### Playing media

These work in the Media player and in apps that play something (Night Radio, Ambient).

| Remote button | Keyboard | Remote key | What it does |
| --- | --- | --- | --- |
| Play/Pause | P | `MediaPlayPause` | Play or pause. |
| Play | (remote only) | `MediaPlay` | Play. |
| Pause | Pause | `MediaPause`, `Pause` | Pause. |
| Stop | (remote only) | `MediaStop` | Stop and close the player. |
| Fast forward | ] | `MediaFastForward` | Skip forward 10 seconds. |
| Rewind | [ | `MediaRewind` | Skip back 10 seconds. |
| Next | . or > | `MediaTrackNext` | Next scene or item (Ambient). |
| Previous | , or < | `MediaTrackPrevious` | Previous scene or item (Ambient). |

### Sound

| Remote button | Keyboard | Remote key | What it does |
| --- | --- | --- | --- |
| Volume + | + or = | `AudioVolumeUp` | Turn the Control Room TV OS volume up by 10. |
| Volume − | − or _ | `AudioVolumeDown` | Turn it down by 10. |
| Mute | M | `AudioVolumeMute` | Mute or unmute. |
| Brightness + | } | `MonBrightnessUp`, `BrightnessUp` | Brighten the Control Room TV OS picture by 10% (it does not change the TV backlight). |
| Brightness − | { | `MonBrightnessDown`, `BrightnessDown` | Dim it by 10%, down to 30%. |

While you type in a text field, letter and number keys (H, Q, M, P, + and so on) type text, and a keyboard's Home, End, Page Up, and Page Down keys move the cursor. The remote's own buttons (Home, Menu, Volume, …), Esc, and F1–F4 keep working.

### Color buttons

| Remote button | Keyboard | Remote key | Opens (default) |
| --- | --- | --- | --- |
| Red | F6 | `ColorF0Red` | Media |
| Green | F7 | `ColorF1Green` | App Store |
| Yellow | F8 | `ColorF2Yellow` | Browser |
| Blue | F9 | `ColorF3Blue` | Settings |

The TV maker can choose other apps for the color buttons. The Remote guide on the TV shows what each one opens.

## In streaming apps and Browser pages

Conake, YouTube, Netflix, Twitch, Spotify, Prime Video, Disney+, Crunchyroll, Xfinity Stream, Plex, Pluto TV, Tubi, Peacock, HBO Max, Paramount+, Apple TV, YouTube Music, Kick, SoundCloud, RetroCrush, Dailymotion, Pandora, iHeartRadio, PBS KIDS, YouTube Kids, Kanopy, Fubo, Haystack News, Vimeo, Sling TV, Philo, Xumo Play, NBC News NOW, TuneIn, TED, Khan Academy, CuriosityStream, and Browser pages run in their own full-screen browser window with the [remote cursor](#remote-cursor-on-web-pages). Sites built for TVs (such as YouTube's TV interface) also have their own arrow-key controls; press **Menu** or **C** to turn the cursor off and use them.

To come back to Control Room TV OS:

- **In the Control Room TV OS TV session** (chosen at the login screen): press **Home** on the remote, **Home** on a keyboard, or **Super+H**. The app window closes and the Control Room TV OS start screen comes back.
- **Anywhere else**: close the window with **Alt+F4** or **Ctrl+Shift+Q**. In the browser preview, switch back to the Control Room TV OS tab.

## Remote cursor on web pages

On a Control Room TV OS device, every web page opened from Control Room TV OS (Conake and the other launchers, and the Browser app) shows a cursor: a white pointer with a cyan outline and a shadow, so it stands out on light and dark pages.

| Button | Keyboard | In cursor mode | In Scroll mode |
| --- | --- | --- | --- |
| Arrows | Arrow keys | Move the cursor; it speeds up while held. Pushing against the top or bottom edge scrolls the page | Scroll the page, or the scrolling box under the cursor; faster while held |
| OK | Enter | Click under the cursor | Leave Scroll mode |
| Hold OK | Hold Enter (0.6 s) | Switch to **Scroll mode**: the cursor becomes a scroll icon with a **SCROLL** badge | Back to cursor mode |
| Back | Esc, Backspace | Go back a page (closes the window when there is nothing to go back to) | Leave Scroll mode |
| Menu | C | Turn the cursor off, for sites that use the arrow keys themselves (video players, TV interfaces); press again to turn it on. A toast says which | Same |
| Home | Home, Super+H | Close the page and come back to Control Room TV OS | Same |

- **Typing.** Press **OK** on a text box (a search field, a text area, or an editable area) and the **on-screen keyboard** opens at the bottom of the screen (0.7.3): the arrows move between keys, **OK** types the focused key, **?123**/**ABC** switch between letters and numbers/symbols, **Shift** capitalizes the next letter (press it twice for caps lock), **⌫** deletes, **Enter** (**Go** in a search or form field) sends it and closes the keyboard, and **Back** or **Close** puts it away and hands the arrows back to the cursor. The keys type through the browser's own editing commands, so pages see ordinary input events. With a real keyboard, just type: the on-screen keyboard hides on the first key and the keys go to the field; arrows move inside the text and **Esc** hands the keys back to the cursor. Turn it off in **Settings › Remote › On-screen keyboard** (on by default).
- **Settings › Remote** turns the cursor on or off (on by default), turns the on-screen keyboard on or off (on by default), sets its speed (Slow, Normal, Fast), and how long to hold OK for Scroll mode (0.4, 0.6, 0.8, or 1 s). The cursor follows **Animations**: Full has the click ripple and a pulsing scroll icon, Reduced keeps short fades only, Off has no animation and scrolls a step at a time. Changes apply to the next page you open. **Try the cursor** opens a test page.
- **Limits.** Clicks are synthesized events. Most sites accept them; a few that check for a real mouse (some sign-in buttons, some games) may not. Moving the cursor sends mouse-move events, so menus that open from script on hover work, but CSS `:hover` styles do not light up (browsers only apply them for a real mouse). The cursor runs in the page itself, not inside frames from other sites (embedded players, captchas): click the frame to focus it, then use its own keys, or press **Menu** to hand it the arrows. Google Chrome 137 and later only load the extension with the extra flag Control Room TV OS adds (`--disable-features=DisableLoadExtensionCommandLineSwitch`); if a future Chrome drops that, use Chromium, which loads it as is. Set `CONTROL_CURSOR=0` to leave the cursor out entirely.

## Terminal

**Terminal** (App Store) opens the device's command line full screen. It needs a USB or Bluetooth keyboard: a remote cannot type commands into it. Type `exit`, or press **Home** on the remote in the TV session, to come back to Control Room TV OS.

With only a remote, choose **Control Shell** on the Terminal screen (it opens by itself in the browser preview). It is a sandboxed shell with an on-screen keyboard: press **Down** to reach the **Run**, **Complete**, and keyboard buttons, type with the arrows and Enter, and choose **Done** to close the keyboard. On a keyboard, Up and Down recall earlier commands, Tab completes, Esc clears the line, and Back (Esc) on an empty line leaves.

## Games

- **Snake, Tile Merge:** press Enter to play, the arrows to steer or slide, Enter or Esc to pause.
- **Four in a Row:** Left and Right choose a column, Enter drops a disc, or press 1–7. Up and Down leave the board.
- **Trivia Night:** the arrows and Enter choose an answer, or press 1–4.
- **Block Drop:** Enter plays or pauses. Left and Right move the piece, Up rotates it, Down drops it faster.
- **Mech Pong:** Enter serves or pauses. Against the robot, Up and Down move your paddle. With two players, the left player uses W and S or Channel + and −, and the right player uses Up and Down.
- **Sudoku:** the arrows move between cells and the number keys fill them (0, Backspace, or Delete clears; N toggles notes). With only a remote, press Enter on a cell, pick a number on the pad, and Back returns to the board.
- **World Clock** (utility): **Edit cities**, then Enter adds or removes a city, up to six. Back closes the list.

## Check a remote

**System Info › Remote test** (from the App Store) shows the key name, code, and Control Room TV OS action for every button you press. Start it with Enter. While it runs, buttons do nothing else; press Back twice quickly to stop. If a button shows "No Control Room TV OS action", it is not mapped yet; see [OEM-INTEGRATION.md](OEM-INTEGRATION.md).

## Exit Control Room TV OS

Press **Q** to open Quick settings, then choose **Power › Exit Control Room TV OS**. In the TV session this logs out and returns to the login screen.

## Remote settings added in 0.7.4

- **Number keys open Favorites** (off by default): on Home, 1–9 open the Favorites in order; a number with no favorite shows a hint. 0 still starts a search.
- **Button sounds** (off by default): a soft tick when focus moves and a click on OK, at the Control Room TV OS volume; muted when Control Room TV OS is muted.
- **Keyboard layout**: QWERTY (default), AZERTY, QWERTZ, or ABC for the on-screen keyboards in Search, the App Store, Browser, Notes, and Terminal. The web-page keyboard of the remote cursor stays QWERTY.
- **Power saving** (Settings › Power saving): any button press wakes a dimmed picture, and pressing a button during the one-minute standby warning keeps the TV on.

## Game controllers (0.8.5)

Any game controller the browser recognizes (USB or Bluetooth, Xbox, PlayStation, and most "standard layout" pads) moves around Control Room TV OS like the remote: **A** selects, **B** goes back, **X** shows info, **Y** opens Search, **View/Select** opens Recent apps, **Menu/Start** opens options or Quick settings, **Guide/PS** goes Home, the **D-pad** and **left stick** move, and **LB/RB** jump a page. Press any button once after connecting so the browser sees it. Settings › Game Mode turns controller navigation off, swaps A and B, sets the stick sensitivity, and shows a live button test. Games and apps in front of Control Room TV OS read the controller themselves.
