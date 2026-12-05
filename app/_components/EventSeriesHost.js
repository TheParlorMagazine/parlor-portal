import styles from './publicEvents.module.css'

export default function EventSeriesHost({ series }) {
  return (
    <section className={styles.series} aria-label="Event host">
      <span className={styles.seriesEyebrow}>Hosted by</span>
      <div className={styles.seriesContent}>
        {series.image && <img className={styles.seriesImage} src={series.image} alt="" />}
        <div>
          <h2>{series.name}</h2>
          <p>A recurring series from The Parlor.</p>
          <p>{series.description}</p>
        </div>
      </div>
    </section>
  )
}
