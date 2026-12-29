on run argv
  with timeout of 300 seconds
  tell application "Microsoft Word"
    open (POSIX file (item 1 of argv))
    set d to active document
    save as d file name (item 2 of argv) file format format PDF
    close d saving no
  end tell
  end timeout
end run
