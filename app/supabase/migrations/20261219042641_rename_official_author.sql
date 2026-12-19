-- La app pasó a llamarse GammaLibre: los presets oficiales se firman con el nombre nuevo.
update public.presets
set author_name = 'GammaLibre'
where official and author_name = 'OpenGamma';
