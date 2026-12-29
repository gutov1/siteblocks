on run argv
  with timeout of 300 seconds
  tell application "Microsoft Word"
    try
      close every document saving no
    end try
    open (POSIX file (item 1 of argv))
    set d to active document
    try
      update (table of contents 1 of d)
    end try
    save as d file name (item 2 of argv) file format format document
    close d saving no
  end tell
  end timeout
end run
