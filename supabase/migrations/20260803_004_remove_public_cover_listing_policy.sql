-- BOOK CORNER — REMOVE UNNECESSARY PUBLIC BUCKET LISTING
-- Public cover URLs remain accessible because book-covers is a public bucket.
-- Anonymous visitors do not need permission to enumerate every stored filename.

drop policy if exists "public can view book covers"
on storage.objects;
