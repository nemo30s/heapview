# The CI image with the pinned build and lint tools already installed, so a local check starts at
# the build. tools/check.sh builds it from gcc or emsdk; Docker reuses it until requirements change.
ARG base
FROM ${base}
COPY requirements.txt /tmp/requirements.txt
RUN apt-get -qq update && apt-get -qq install -y python3-venv >/dev/null \
  && python3 -m venv /opt/tools && /opt/tools/bin/pip install -q -r /tmp/requirements.txt
ENV PATH=/opt/tools/bin:$PATH
