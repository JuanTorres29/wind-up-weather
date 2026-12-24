export const CODE = 'https://github.com/JuanTorres29/wind-up-weather';

export function Sources() {
  return (
    <footer className="part sources">
      <h2>Where the weather comes from</h2>
      <div className="sources-text">
        <p>
          <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>, from ERA5: the weather of every hour since 1940, worked out again
          by the European weather centre from the measurements of each day. It averages over squares some 10 to 25 km wide, so it can miss
          a shower on one street or the coldest corner of a valley. On 21 July 1983 the thermometer at Vostok read −89.2 °C; the archive stops at −79.
        </p>
        <p>
          The height of the sun is calculated, and the hours are those of the clocks in that place on that day. Your browser asks the archive
          for a place and a date and does the rest itself. Nothing about you is stored, and the words you write for the strip stay in its link.
        </p>
        <p>
          The measures of the strips come from two open-source projects, <a href="https://github.com/simon-budig/lamusica">lamusica</a> and{' '}
          <a href="https://github.com/orsinium-labs/punchline">punchline</a>. The artist Sara Bouchard got here first, by hand: her{' '}
          <a href="https://graphicarts.princeton.edu/2018/12/04/audio-weather/">Weather Box</a> plays twelve punched scores, each with a month of weather in Central Park.
        </p>
        <p>
          Place names come from GeoNames. Contains modified Copernicus Climate Change Service information; neither the European Commission
          nor ECMWF is responsible for the use made of it here.
        </p>
        <p>Made by Juan Torres. <a href={CODE}>The code is open</a>, under the MIT licence.</p>
      </div>
    </footer>
  );
}
